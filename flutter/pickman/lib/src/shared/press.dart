/// What every control does with a finger, a mouse and a keyboard, as section 1 of the components says.
library;

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../theme/moving.dart';
import '../theme/press_reach.dart';
import '../theme/theme.dart';
import 'label_name.dart';
import 'look.dart';
import 'panel_scope.dart';
import 'panel_stack.dart';
import 'press_gate.dart';
import 'trigger_scope.dart';

/// A control that is pressed. [builder] draws it and is given the states that hold: hover, pressed and
/// focus.
///
/// - Hover is for a mouse and a pen. A finger has none.
/// - Pressed begins when the pointer goes down, and holds while it is down in the press area.
/// - [onPress] comes when the pointer lets go in the press area, where that is then, and at once for one of
///   the [keys].
/// - Focus holds while the control has the focus and the user came to it with the keyboard. A press
///   gives the control the focus too.
///
/// A press that is on its way is lost for good when the control is disabled or busy when it begins or in the
/// meantime, also when it is so no more once the pointer lets go. A [PressGate] around it shuts it without a build.
///
/// In the trigger of a panel it also opens and closes that, and is announced as expanded or not. While a
/// panel is open, a press outside only closes it, also one of a screen reader: the control does not get it,
/// nor look pressed.
///
/// The control is as large as what [builder] draws. Its press area is at least [least] in both
/// directions, reaches out of the control where that is smaller, and takes no room in the layout.
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.least,
    required this.semantics,
    required this.builder,
    this.onPress,
    this.disabled = false,
    this.focusNode,
    this.pressName,
    this.keys = enterAndSpace,
    this.changesByLabel = false,
  });

  /// The keys of a Button.
  static const enterAndSpace = [
    LogicalKeyboardKey.enter,
    LogicalKeyboardKey.numpadEnter,
    LogicalKeyboardKey.space,
  ];

  final double least;

  /// The role, the name and the states of the control. A screen reader gets nothing of what [builder]
  /// draws. That it is disabled, has the focus and can be pressed is added here.
  final SemanticsProperties semantics;

  final Widget Function(BuildContext context, Set<LookState> states) builder;

  /// Null while the control is busy: it then keeps the focus and takes no press.
  final VoidCallback? onPress;

  /// It reacts to nothing, and Tab skips it. To dim it is up to [builder].
  final bool disabled;

  /// The focus of the control. Without one, it makes its own.
  final FocusNode? focusNode;

  /// The text of a Button known by name in a group, which may differ from its accessible name.
  final String? pressName;

  final List<LogicalKeyboardKey> keys;

  /// Whether a press on its Label presses it, as with a Checkbox and a Switch. Any other control only gets
  /// the focus from there.
  final bool changesByLabel;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> with FocusFromKey {
  FocusNode? _own;
  FocusNode get _focus => widget.focusNode ?? (_own ??= FocusNode());

  var _hovered = false;

  /// The pointer that went down on the control, until it lets go.
  int? _pointer;

  /// Whether that pointer is in the press area.
  var _isInside = false;

  /// Whether the press that began last still counts.
  var _counts = false;

  var _gate = const PressGate.none(child: SizedBox.shrink());

  bool get _isDisabled => widget.disabled || (_gate.isShut?.value ?? false);

  bool get _takesPress => !_isDisabled && widget.onPress != null;

  /// The panel that this is the trigger of, and the focus node that it knows.
  var _trigger = const TriggerScope.none(child: SizedBox.shrink());
  FocusNode? _known;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final trigger = TriggerScope.of(context);
    if (trigger.controls != _trigger.controls) _leaveTrigger();
    _trigger = trigger;
    _joinTrigger();
    final gate = PressGate.of(context);
    if (gate.isShut != _gate.isShut) {
      _gate.isShut?.removeListener(_turnGate);
      gate.isShut?.addListener(_turnGate);
    }
    _gate = gate;
  }

  @override
  void didUpdateWidget(Pressable before) {
    super.didUpdateWidget(before);
    _joinTrigger();
    final isAnother =
        _gate.isKnownByName &&
        (before.pressName != widget.pressName ||
            before.semantics.label != widget.semantics.label);
    if (!_takesPress || isAnother) _counts = false;
  }

  /// This comes while something else is built, so nothing is drawn anew by it.
  void _turnGate() {
    if (!_takesPress) _counts = false;
    _focus.canRequestFocus = !_isDisabled;
  }

  @override
  void deactivate() {
    _leaveTrigger();
    super.deactivate();
  }

  @override
  void activate() {
    super.activate();
    _joinTrigger();
  }

  void _joinTrigger() {
    if (_known == _focus) return;
    _leaveTrigger();
    _trigger.controls?.add(_known = _focus);
  }

  void _leaveTrigger() {
    if (_known case final known?) _trigger.controls?.remove(known);
    _known = null;
  }

  @override
  void dispose() {
    // A pointer that is down goes on sending its events to a control that is gone.
    _pointer = null;
    _gate.isShut?.removeListener(_turnGate);
    _own?.dispose();
    super.dispose();
  }

  /// Whether a point of the window is in the press area, where the control stands now. The events of a pointer
  /// know only where it stood when the pointer went down.
  bool _isInArea(Offset position, {bool forPress = false}) {
    final object = context.findRenderObject()! as RenderPressArea;
    return object.area.contains(object.globalToLocal(position)) &&
        (_gate.allowsPress?.call(context, position, forPress: forPress) ??
            true);
  }

  void _press() {
    // First, so that a panel that opens now gives the focus back to this control.
    _focus.requestFocus();
    forgetKey();
    widget.onPress!();
    if (mounted) _trigger.onPress?.call(_focus);
  }

  /// A screen reader presses without a pointer, so it is asked here what that means to an open panel.
  void _pressBySemantics() {
    final around = PanelScope.panelAround(context);
    if (!panelStack.closeForPress(_focus, around: around)) _press();
  }

  void _goDown(PointerDownEvent event) {
    if (_pointer != null ||
        event.buttons != kPrimaryButton ||
        panelStack.hasTaken(event.pointer)) {
      return;
    }
    setState(() {
      _pointer = event.pointer;
      _position = event.position;
      _isInside = _gate.allowsPress?.call(context, event.position) ?? true;
      _counts = _isInside && _takesPress;
    });
    if (_gate.isShut != null) _follow(event.pointer);
  }

  late Offset _position;

  /// A Button that moves out from under the finger in a group loses this press, even if it comes back.
  /// Follow the frames that the application draws, without asking it for another one just to look.
  void _follow(int pointer) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _pointer != pointer || !_counts) return;
      if (_isInside && !_isInArea(_position)) {
        setState(() => _counts = false);
      } else {
        _follow(pointer);
      }
    });
  }

  void _move(PointerMoveEvent event) {
    if (event.pointer != _pointer) return;
    _position = event.position;
    final isInside = _isInArea(event.position);
    if (isInside != _isInside) setState(() => _isInside = isInside);
  }

  void _release(int pointer) {
    if (pointer == _pointer) setState(() => _pointer = null);
  }

  KeyEventResult _onKey(FocusNode node, KeyEvent event) {
    final isOne = widget.keys.any(
      (key) => SingleActivator(key).accepts(event, HardwareKeyboard.instance),
    );
    if (!isOne) return KeyEventResult.ignored;
    // A key that is held down presses once.
    if (event is KeyDownEvent && _takesPress) _press();
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    final states = {
      if (_hovered && !_isDisabled) LookState.hover,
      if (_pointer != null && _isInside && _counts && _takesPress)
        LookState.pressed,
      if (isFocusedByKey) LookState.focus,
    };
    return PressArea(
      least: widget.least,
      control: widget.focusNode,
      child: NamedByLabel(
        control: widget.focusNode,
        properties: widget.semantics,
        child: _gate.announce(
          disabled: widget.disabled,
          child: Semantics(
            enabled: _gate.isShut == null ? !widget.disabled : null,
            expanded: _trigger.expanded,
            onTap: _takesPress ? _pressBySemantics : null,
            child: MouseRegion(
              onEnter: (_) => setState(() => _hovered = true),
              onExit: (_) => setState(() => _hovered = false),
              // In a list that scrolls, Flutter reports a press up to 100 ms late. So the pressed look
              // follows the pointer itself.
              child: Listener(
                onPointerDown: _goDown,
                onPointerMove: _move,
                onPointerUp: (event) => _release(event.pointer),
                onPointerCancel: (event) => _release(event.pointer),
                child: RawGestureDetector(
                  behavior: HitTestBehavior.opaque,
                  excludeFromSemantics: true,
                  gestures: {_Tap: _tap},
                  child: Actions(
                    actions: {
                      if (widget.changesByLabel) PressFromLabel: _fromLabel,
                    },
                    child: Focus(
                      focusNode: _focus,
                      canRequestFocus: !_isDisabled,
                      onFocusChange: changeFocus,
                      onKeyEvent: _onKey,
                      child: ExcludeSemantics(
                        child: Builder(
                          builder: (context) => widget.builder(context, states),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  late final _fromLabel = CallbackAction<PressFromLabel>(
    onInvoke: (_) {
      if (_takesPress) _press();
      return null;
    },
  );

  late final _tap = GestureRecognizerFactoryWithHandlers<_Tap>(
    _Tap.new,
    (tap) => tap
      ..onTapUp = (details) {
        if (_counts &&
            _takesPress &&
            _isInArea(details.globalPosition, forPress: true)) {
          _press();
        }
      }
      ..onLost = _release,
  );
}

/// A press on [child] that only leads to a control elsewhere, as one on a Label does. It counts when it ends
/// on this too, where a new press would come to it then: not beside it, and not on something that lies over
/// it, such as a Button. Where it went in between does not matter. A list that scrolls takes it over. It is
/// nothing to a screen reader.
///
/// It may also end on a [MetaData] with the same [piece], such as the Input beside a text of its group.
///
/// Where it ends is decided when the pointer lets go, by what the user sees then. It acts once no other gesture
/// can win any more, which is later where something around this waits for a second tap.
///
/// A press is lost for good when this moves out from under it, or when [target] is another one or none in a frame
/// before it acts. One that begins while [target] is null is none at all: what stands around this gets the tap.
class LeadingPress extends StatefulWidget {
  const LeadingPress({
    super.key,
    required this.target,
    required this.onPress,
    this.piece,
    this.child,
  });

  /// What a press leads to now, which `==` tells from any other. Null while it does nothing.
  final Object? Function() target;

  final VoidCallback onPress;

  final Object? piece;

  final Widget? child;

  @override
  State<LeadingPress> createState() => _LeadingPressState();
}

class _LeadingPressState extends State<LeadingPress> {
  /// The pointer that went down on this, until its press acts or is none.
  int? _pointer;

  /// Whether that pointer is still down, where it is, and whether that is on this.
  var _isDown = false;
  late Offset _position;
  var _isInside = false;

  /// What the press that began last leads to. Null once it is lost.
  Object? _target;

  void _goDown(PointerDownEvent event) {
    // One that has let go and waits gives way to the next one, as in Flutter's own recogniser.
    if (_isDown || event.buttons != kPrimaryButton) return;
    _pointer = event.pointer;
    _position = event.position;
    _isDown = _isInside = true;
    _target = widget.target();
    _follow(event.pointer);
  }

  void _move(PointerMoveEvent event) {
    if (event.pointer != _pointer) return;
    _position = event.position;
    _isInside = _isMetAt(_position);
  }

  /// This comes before the recogniser hears of it, and with the layout of the last frame.
  void _lift(PointerUpEvent event) {
    if (event.pointer != _pointer) return;
    if (!_isMetAt(event.position)) _target = null;
    // From here on it may move away.
    _isDown = _isInside = false;
  }

  void _release(int pointer) {
    if (pointer != _pointer) return;
    _pointer = _target = null;
    _isDown = false;
  }

  /// Looks at the frames that the application draws, and asks for none.
  void _follow(int pointer) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _pointer != pointer || _target == null) return;
      if (_target != widget.target() || _isInside && !_isMetAt(_position)) {
        _target = null;
      } else {
        _follow(pointer);
      }
    });
  }

  @override
  void dispose() {
    // A pointer that is down goes on sending its events to what is gone.
    _pointer = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: _goDown,
    onPointerMove: _move,
    onPointerUp: _lift,
    onPointerCancel: (event) => _release(event.pointer),
    child: RawGestureDetector(
      behavior: HitTestBehavior.opaque,
      excludeFromSemantics: true,
      gestures: {_Tap: _tap},
      child: widget.child,
    ),
  );

  late final _tap = GestureRecognizerFactoryWithHandlers<_Tap>(
    _Tap.new,
    (tap) => tap
      ..takesPart = (() => widget.target() != null)
      ..onTapUp = (_) {
        final counts = _target != null && _target == widget.target();
        _pointer = _target = null;
        if (counts) widget.onPress();
      }
      ..onLost = _release,
  );

  bool _isMetAt(Offset position) {
    final result = HitTestResult();
    WidgetsBinding.instance.hitTestInView(
      result,
      position,
      View.of(context).viewId,
    );
    final own = context.findRenderObject();
    return result.path.any(
      (entry) => switch (entry.target) {
        RenderMetaData(:final metaData?) when metaData == widget.piece => true,
        final target => target == own,
      },
    );
  }
}

/// The press on a Label, which goes to the control that it names: a [Pressable] that
/// [Pressable.changesByLabel] takes it from the context of its focus node.
class PressFromLabel extends Intent {
  const PressFromLabel();

  /// What a press on the Label of the control with this focus node does: the control gets the focus, and a
  /// Checkbox and a Switch take the press too.
  static void on(FocusNode control) {
    control.requestFocus();
    if (control.context case final context?) {
      Actions.maybeInvoke(context, const PressFromLabel());
    }
  }
}

/// Tells whether the keyboard brought the focus: only then the focus line shows. Whoever mixes it in
/// hands every gain and loss of its focus to [changeFocus].
mixin FocusFromKey<T extends StatefulWidget> on State<T> {
  /// Whether it has the focus and the user came to it with the keyboard.
  bool get isFocusedByKey => _focusedByKey;
  var _focusedByKey = false;

  /// The same of the focus that it lost last, and what the user had touched until then.
  var _lost = (byKey: false, touches: -1);

  @override
  void initState() {
    super.initState();
    _LastInput.watch();
  }

  @override
  void dispose() {
    _LastInput.unwatch();
    super.dispose();
  }

  void changeFocus(bool hasFocus) {
    setState(() {
      if (hasFocus) {
        // Flutter gives the focus back with the window that the user left and comes back to. The user
        // has brought nothing here then, and the last key was Alt.
        final isBack = _lost.touches == _LastInput.touches;
        _focusedByKey = isBack ? _lost.byKey : _LastInput.wasKey;
      } else {
        _lost = (byKey: _focusedByKey, touches: _LastInput.touches);
        _focusedByKey = false;
      }
    });
  }

  /// A press with the pointer takes the line away and leaves the focus.
  void forgetKey() {
    if (_focusedByKey && !_LastInput.wasKey) {
      setState(() => _focusedByKey = false);
    }
  }
}

/// A tap that may go anywhere before it lets go, because only where it lets go counts. A list that
/// scrolls still takes it over.
class _Tap extends TapGestureRecognizer {
  _Tap() : super(preAcceptSlopTolerance: null, postAcceptSlopTolerance: null);

  /// Something else took this pointer over. [onTapCancel] would come only after a press that was
  /// reported, so not for a list that begins to scroll within 100 ms.
  ValueChanged<int>? onLost;

  /// Whether it wants a pointer that goes down now. One that it does not want is left to all others.
  ValueGetter<bool>? takesPart;

  @override
  bool isPointerAllowed(PointerDownEvent event) =>
      (takesPart?.call() ?? true) && super.isPointerAllowed(event);

  @override
  void rejectGesture(int pointer) {
    super.rejectGesture(pointer);
    onLost?.call(pointer);
  }
}

/// What the user touched last: the keyboard, or a finger, a mouse or a pen. The focus line shows only
/// where the keyboard brought the focus, and Flutter does not tell a click from a key.
abstract final class _LastInput {
  static var _watchers = 0;
  static var _wasKey = false;

  /// How often the user has pressed a key or put a pointer down.
  static var touches = 0;

  /// Whether it was a key. Those of a keyboard on the screen do not count.
  static bool get wasKey =>
      _wasKey &&
      FocusManager.instance.highlightMode == FocusHighlightMode.traditional;

  /// Listens as long as there is a control.
  static void watch() {
    if (_watchers++ > 0) return;
    HardwareKeyboard.instance.addHandler(_onKey);
    GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
  }

  static void unwatch() {
    if (--_watchers > 0) return;
    HardwareKeyboard.instance.removeHandler(_onKey);
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
  }

  static bool _onKey(KeyEvent event) {
    _wasKey = true;
    // One that is held down counts each time that it comes: Tab moves the focus with each.
    if (event is! KeyUpEvent) touches++;
    return false;
  }

  static void _onPointer(PointerEvent event) {
    if (event is! PointerDownEvent) return;
    _wasKey = false;
    touches++;
  }
}

/// Shows [child] at [scale] and goes there on the spring of [motion], as a control does while it is
/// pressed. The press area keeps its size.
class PressScale extends StatefulWidget {
  const PressScale({
    super.key,
    required this.scale,
    required this.motion,
    required this.child,
  });

  final double scale;
  final LookMotion motion;
  final Widget child;

  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale>
    with SingleTickerProviderStateMixin {
  late final _scale = MovingValue(this, widget.scale, MovingKind.place);

  @override
  void dispose() {
    _scale.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _scale
      ..reduced = PmTheme.of(context).reduced
      ..to(widget.scale, widget.motion.transition!);
    return AnimatedBuilder(
      animation: _scale,
      child: widget.child,
      builder: (context, child) =>
          Transform.scale(scale: _scale.value, child: child),
    );
  }
}
