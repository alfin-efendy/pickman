/// The handles and the toolbar of a text field: what brings them, what they do, and what takes them away.
library;

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../theme/report.dart';
import 'selection_deeds.dart';
import 'selection_drag.dart';
import 'selection_layer.dart';
import 'selection_system_menu.dart';
import 'selection_toolbar.dart';

/// What [SelectionTools] are drawn with. Its caller takes all of it from its look file.
typedef SelectionToolsLook = ({
  double handleSize,
  Color handleFill,

  /// Between the selection and the toolbar.
  double toolbarOffset,
  SelectionToolbarLook toolbar,
});

/// Stands around the [EditableText] in [child], and shows two handles and a toolbar for what a finger or a pen
/// has selected there. They stand in the overlay of the whole application and belong to the field: a press on the
/// toolbar or on a drop takes no focus and is none outside of it. Beside its drop, a handle takes only a drag, and any
/// other press is one on what lies there.
///
/// The gestures of the field call [SelectionToolsState.show] and [SelectionToolsState.hide]. All else that takes
/// them away it finds out by itself: a tap elsewhere, a mouse, a key, another selection, the focus that goes.
/// While a finger is on the text or on a handle, and while something around the text scrolls, there is no toolbar.
///
/// On an iPhone that has a menu of its own for this, that stands in for the toolbar, unless the text is read
/// only.
///
/// Without an `Overlay` above it there is nothing for them to stand in. Then it says so in development builds, and
/// none of them comes. All else works.
class SelectionTools extends StatefulWidget {
  const SelectionTools({
    super.key,
    required this.name,
    required this.look,
    required this.editable,
    required this.surface,
    required this.text,
    required this.hasFocus,
    required this.readOnly,
    required this.isObscured,
    required this.child,
  });

  /// What a report calls the field, such as `PmInput "Name"`.
  final String name;

  final SelectionToolsLook look;
  final GlobalKey<EditableTextState> editable;

  /// All that hears a press for the text.
  final GlobalKey surface;

  final TextEditingController text;

  /// Whether the field has the focus and is not disabled. Without it nothing is there.
  final bool hasFocus;

  final bool readOnly;

  /// Whether the text is a password, which nobody takes out of the field.
  final bool isObscured;

  final Widget child;

  @override
  State<SelectionTools> createState() => SelectionToolsState();
}

class SelectionToolsState extends State<SelectionTools> {
  final _portal = OverlayPortalController();

  /// Whether there is an overlay for them.
  var _hasOverlay = false;

  /// Whether a finger has brought them and nothing has taken them away since.
  var _isOn = false;

  /// Whether the toolbar belongs to them, also while it is not to be seen.
  var _hasToolbar = false;

  late final _deeds = SelectionDeeds(
    () => widget.editable.currentState,
    onAnswer: _answered,
  );

  /// Whether it is known what can be pasted. No button comes later, under the finger.
  bool get _isKnown => widget.readOnly || _deeds.clipboard.isKnown;

  /// What the layer saw last. Null until it has looked.
  SelectionView? _view;

  /// The fingers on the text.
  final _fingers = <int>{};

  late var _value = widget.text.value;
  TextSelection get _selection => _value.selection;

  /// What scrolls the text: the field itself, and everything around it.
  List<ScrollableState> _around = const [];
  List<ScrollPosition> _scrolls = const [];

  /// Whether the system has a menu for this, which then stands in for the toolbar. It has none for a text that
  /// is read only.
  bool get _usesSystemMenu => _hasSystemMenu && !widget.readOnly;
  var _hasSystemMenu = false;

  late final _systemMenu = SelectionSystemMenu(
    onGone: () {
      // It may have copied something.
      _deeds.clipboard.ask();
      hideToolbar();
    },
  );

  /// Whether the toolbar is there, or would be if it were not for a finger or a scroll.
  bool get hasToolbar => _isOn && _hasToolbar;

  bool get _hasSelection => _selection.isValid && !_selection.isCollapsed;

  bool get _showsToolbar =>
      hasToolbar &&
      _isKnown &&
      _fingers.isEmpty &&
      !_drag.isDragging &&
      !_scrolls.any((one) => one.isScrollingNotifier.value) &&
      (_view == null || _view!.around != null) &&
      _canAct.isNotEmpty;

  /// What can act on the text now.
  List<SelectionDeed> get _canAct => _deeds.on(
    _value,
    readOnly: widget.readOnly,
    isObscured: widget.isObscured,
  );

  @override
  void initState() {
    super.initState();
    widget.text.addListener(_textChanged);
    _watchClipboard();
  }

  void _watchClipboard() =>
      _deeds.clipboard.isOn = widget.hasFocus && !widget.readOnly;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _around = [
      for (
        var scroll = Scrollable.maybeOf(context);
        scroll != null;
        scroll = Scrollable.maybeOf(scroll.context)
      )
        scroll,
    ];
    _hasOverlay = Overlay.maybeOf(context, rootOverlay: true) != null;
    if (!_hasOverlay) {
      _stop();
      report(
        widget.name,
        'there is no Overlay above it, so a finger gets no handles and no toolbar for what it selects. A Navigator '
        'brings one, and so does Overlay.wrap.',
      );
    }
    if (_isOn) _watchScrolls();
    _hasSystemMenu = SystemContextMenu.isSupported(context);
  }

  @override
  void didUpdateWidget(SelectionTools oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.hasFocus && oldWidget.hasFocus) leave();
    if (widget.readOnly != oldWidget.readOnly ||
        widget.isObscured != oldWidget.isObscured) {
      _deeds.turns.leave();
    }
    // The menu of the system needs the keyboard too, which comes back with the next frame when a text is not
    // read only any more. The answer comes after that.
    _watchClipboard();
  }

  @override
  void dispose() {
    widget.text.removeListener(_textChanged);
    _stop();
    FocusManager.instance.removeEarlyKeyEventHandler(_onKey);
    for (final pointer in _fingers) {
      GestureBinding.instance.pointerRouter.removeRoute(pointer, _onFinger);
    }
    _deeds.clipboard.isOn = false;
    _systemMenu.dispose();
    _drag.dispose();
    super.dispose();
  }

  /// Draws itself again, as soon as that may be.
  void _change() {
    if (!mounted) return;
    void draw() {
      if (!mounted) return;
      // A portal cannot come or go while the page is built.
      if (_portal.isShowing != _isOn) _isOn ? _portal.show() : _portal.hide();
      setState(() {});
    }

    if (SchedulerBinding.instance.schedulerPhase ==
        SchedulerPhase.persistentCallbacks) {
      SchedulerBinding.instance
        ..addPostFrameCallback((_) => draw())
        ..ensureVisualUpdate();
    } else {
      draw();
    }
  }

  /// A finger has selected something, or wants the toolbar at the caret.
  void show({Offset? doubleTap}) {
    if (!_hasOverlay) return;
    _second = doubleTap;
    _waitForThird();
    final wasOn = _isOn;
    _isOn = _hasToolbar = true;
    // A finger that is on a handle meant the selection before.
    _drag.stop();
    if (!wasOn) {
      _view = null;
      FocusManager.instance.addEarlyKeyEventHandler(_onKey);
      GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
    }
    _watchScrolls();
    _deeds.clipboard.ask();
    _answered();
    // The field asks for the focus with the same gesture, and may not get it.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (mounted && _isOn && !widget.hasFocus) hide();
    });
  }

  /// Takes the handles and the toolbar away. The selection stays.
  void hide() {
    if (!_isOn) return;
    _stop();
    _change();
  }

  /// Takes only the toolbar away.
  void hideToolbar() {
    if (!hasToolbar) return;
    if (!_hasSelection) return hide();
    _hasToolbar = false;
    _systemMenu.hide();
    _change();
  }

  void _stop() {
    if (!_isOn) return;
    _isOn = _hasToolbar = false;
    _second = null;
    _series?.cancel();
    _drag.stop();
    _deeds.turns.next();
    _elsewhere.clear();
    _onTools.clear();
    _systemMenu.hide();
    if (!_isEscapeDown) {
      FocusManager.instance.removeEarlyKeyEventHandler(_onKey);
    }
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
    for (final scroll in _scrolls) {
      scroll.isScrollingNotifier.removeListener(_change);
    }
    _scrolls = const [];
  }

  /// The field has lost the focus.
  void leave() {
    _deeds.turns.leave();
    // What lies beside a drop may take the focus as soon as a finger is down there. A drag brings it back.
    final mayDrag = _onPage.values.any((press) => !isMouse(press.down.kind));
    if (mayDrag && _focus.canRequestFocus) return;
    hide();
  }

  FocusNode get _focus => widget.editable.currentState!.widget.focusNode;

  /// The application has set another text.
  void replaced() => _deeds.turns.leave();

  /// It is known what the clipboard holds, or it is asked anew.
  void _answered() {
    // At a caret where nothing can act there is nothing to take away again.
    if (_isOn && _isKnown && !_hasSelection && _canAct.isEmpty) return hide();
    _change();
  }

  void _watchScrolls() {
    for (final scroll in _scrolls) {
      scroll.isScrollingNotifier.removeListener(_change);
    }
    _scrolls = [
      for (final scroll in _around) scroll.position,
      if (widget.editable.currentState?.renderEditable.offset
          case final ScrollPosition own)
        own,
    ];
    for (final scroll in _scrolls) {
      scroll.isScrollingNotifier.addListener(_change);
    }
  }

  /// The text or what is selected of it has changed, by the user or by the application.
  void _textChanged() {
    final TextEditingValue(text: textBefore, selection: before) = _value;
    _value = widget.text.value;
    if (_value.text != textBefore ||
        _selection.start != before.start ||
        _selection.end != before.end) {
      // A finger that is only resting on a handle meant the old text and selection. An actual drag goes on.
      if (_isOn && !_drag.isDragging) _drag.stop();
      _deeds.turns.next();
    }
    if (_isOn && !_hasSelection) {
      final isSameCaret =
          before.isCollapsed && before.extentOffset == _selection.extentOffset;
      if (!isSameCaret) return hide();
    }
    // The actions for a screen reader change too.
    _change();
  }

  // The pointers.

  /// Where each finger went down that is neither on the text nor on what belongs to it.
  final _elsewhere = <int, Offset>{};

  /// The pointers on the handles and on the toolbar.
  final _onTools = <int>{};

  // Flutter counts from the second up to the third down. On a handle it gets that down only on release,
  // so remember one that arrived in time. The double tap itself can be recognised before or after its up.
  Offset? _second;
  Timer? _series;
  int? _third;
  bool get wasThirdTap => _wasThirdTap;
  var _wasThirdTap = false;

  void _waitForThird() {
    _series?.cancel();
    if (_second != null && _fingers.isEmpty) {
      _series = Timer(kDoubleTapTimeout, () => _second = null);
    }
  }

  /// A pointer goes down on the field.
  void goDown(PointerDownEvent event) {
    _wasThirdTap = event.pointer == _third;
    _second = null;
    if (isMouse(event.kind)) return hide();
    if (!_fingers.add(event.pointer)) return;
    GestureBinding.instance.pointerRouter.addRoute(event.pointer, _onFinger);
    if (_isOn) _change();
  }

  void _onFinger(PointerEvent event) {
    if (event is! PointerUpEvent && event is! PointerCancelEvent) return;
    GestureBinding.instance.pointerRouter.removeRoute(event.pointer, _onFinger);
    _fingers.remove(event.pointer);
    if (_second != null) _waitForThird();
    if (_isOn) _change();
  }

  /// Hears of every pointer in the application, after what it went down on.
  void _onPointer(PointerEvent event) {
    final PointerEvent(:pointer, :position) = event;
    if (event is PointerDownEvent) {
      if (_fingers.contains(pointer) || _onTools.contains(pointer)) return;
      if (isMouse(event.kind)) return hide();
      _elsewhere[pointer] = position;
    } else if (event is PointerMoveEvent) {
      // One that goes further scrolls the page, and that takes nothing away.
      final start = _elsewhere[pointer];
      if (start != null && (position - start).distance > kTouchSlop) {
        _elsewhere.remove(pointer);
      }
    } else if (event is PointerUpEvent || event is PointerCancelEvent) {
      _onTools.remove(pointer);
      final isTap = _elsewhere.remove(pointer) != null;
      if (isTap && event is PointerUpEvent) hide();
    }
  }

  // The keys.

  /// Whether the Escape that took them away is still held down.
  var _isEscapeDown = false;

  /// What does nothing to a text by itself.
  static final _silentKeys = {
    LogicalKeyboardKey.shiftLeft,
    LogicalKeyboardKey.shiftRight,
    LogicalKeyboardKey.controlLeft,
    LogicalKeyboardKey.controlRight,
    LogicalKeyboardKey.altLeft,
    LogicalKeyboardKey.altRight,
    LogicalKeyboardKey.metaLeft,
    LogicalKeyboardKey.metaRight,
    LogicalKeyboardKey.capsLock,
    LogicalKeyboardKey.fn,
    LogicalKeyboardKey.audioVolumeUp,
    LogicalKeyboardKey.audioVolumeDown,
    LogicalKeyboardKey.audioVolumeMute,
  };

  /// Comes before any other widget hears of the key, a panel around the field as well.
  KeyEventResult _onKey(KeyEvent event) {
    const escape = SingleActivator(LogicalKeyboardKey.escape);
    if (_isEscapeDown && event.logicalKey == LogicalKeyboardKey.escape) {
      if (event is KeyRepeatEvent) return KeyEventResult.handled;
      // It was let go, or goes down anew where nobody has told of that.
      _isEscapeDown = false;
      if (!_isOn) FocusManager.instance.removeEarlyKeyEventHandler(_onKey);
    }
    if (!_isOn || event is KeyUpEvent) return KeyEventResult.ignored;
    if (escape.accepts(event, HardwareKeyboard.instance)) {
      final composing = widget.text.value.composing;
      if (composing.isValid && !composing.isCollapsed) {
        // It belongs to the input method, which has a word in work.
        return KeyEventResult.skipRemainingHandlers;
      }
      if (!_isSeen) return KeyEventResult.ignored;
      _isEscapeDown = true;
      hide();
      return KeyEventResult.handled;
    }
    if (!_silentKeys.contains(event.logicalKey)) hide();
    return KeyEventResult.ignored;
  }

  /// Whether a handle or the toolbar is on the screen.
  bool get _isSeen =>
      _showsToolbar ||
      _hasSelection && (_view == null || _view!.start || _view!.end);

  // The handles.

  late final _drag = HandleDrag(
    editable: () => widget.editable.currentState,
    onStart: () {
      _leavePage();
      if (!_focus.hasFocus) widget.editable.currentState!.requestKeyboard();
      _change();
    },
    // The toolbar may have gone with a copy, and comes back for the new selection.
    onEnd: show,
  );

  /// A press means what lies below the handle: the text, or beside the drop whatever else is on top there. That is
  /// settled when it goes down. A mouse takes both handles away there, and a finger may also begin to drag one.
  void _goDownOnHandle(PointerDownEvent event, HandleEntry at) {
    final isText = _isTextAt(event, at.layer);
    if (isMouse(event.kind)) {
      if (isText && _pressText(event)) return;
      if (!at.isOnDrop) _pressPage(event, at.layer);
      return;
    }
    _onTools.add(event.pointer);
    if (_second case final second?
        when isText &&
            _series?.isActive == true &&
            (second - event.position).distance <= kDoubleTapSlop) {
      _third = event.pointer;
      _second = null;
      _series?.cancel();
    }
    final isTaken = _drag.take(event, isStart: at.isStart, mayBeTap: isText);
    if (isTaken && !isText && !at.isOnDrop) _pressPage(event, at.layer);
  }

  void _followOnHandle(PointerEvent event, HandleEntry at) {
    final PointerEvent(:pointer, :position) = event;
    final isOver = event is PointerUpEvent || event is PointerCancelEvent;
    if (_onPage[pointer] case final press?) {
      if (isOver || isMouse(press.down.kind)) {
        _goOnOnPage(event);
      } else if ((position - press.down.position).distance > kTouchSlop) {
        _leavePage();
      }
      if (isOver) _drag.stop();
    } else if (event is PointerUpEvent) {
      _goUpOnHandle(event, at);
    }
    if (isOver && mounted && _isOn && !_focus.hasFocus) hide();
  }

  /// A tap on the text. Only now is it known to be one, so the text gets all of it at once, before this pointer
  /// leaves its recognizers and its arena.
  void _goUpOnHandle(PointerUpEvent event, HandleEntry at) {
    final down = _drag.tapOf(event);
    if (down == null) return;
    _drag.stop();
    // This is a tap already, not the beginning of a touch: do not start the long press recognizer, which
    // needs the original down from the pointer router.
    final tap = down.original as PointerDownEvent? ?? down;
    if (_pressText(tap.copyWith(kind: PointerDeviceKind.unknown))) {
      // The text has the down through addPointer. Close its arena before the real up reaches it, without
      // sending another down to every listener in the application.
      GestureBinding.instance.gestureArena.close(down.pointer);
    } else if (!at.isOnDrop && _isTextAt(tap, at.layer)) {
      // Below its frame, where its press area goes on.
      _pressPage(tap, at.layer);
      _goOnOnPage(event);
    }
  }

  /// Whether the text is on top below a handle, and not something that lies over it.
  bool _isTextAt(PointerDownEvent down, RenderSelectionLayer layer) {
    final field = widget.surface.currentContext!.findRenderObject();
    return _hitBelow(down, layer).path.any((at) => at.target == field);
  }

  HitTestResult _hitBelow(PointerDownEvent down, RenderSelectionLayer layer) {
    final hits = HitTestResult();
    layer.stepAside(
      () => WidgetsBinding.instance.hitTestInView(
        hits,
        down.position,
        View.of(context).viewId,
      ),
    );
    return hits;
  }

  /// The pointers that went down beside a drop and not on the text, as long as what lies there has them.
  final _onPage = <int, _PagePress>{};

  /// Gives a press beside a drop to what lies there, as a press of its own from its beginning: a Button and what an
  /// application has there judge it by their own rules, and this pointer belongs to the handle.
  void _pressPage(PointerDownEvent down, RenderSelectionLayer layer) {
    final press = _onPage[down.pointer] = _PagePress(down, layer);
    // Flutter would keep the events of such a finger back, until the layer is no longer aside. They go straight to
    // what lies there, and then a page that is left does not cancel them.
    if (GestureBinding.instance.resamplingEnabled &&
        down.kind == PointerDeviceKind.touch) {
      press.hits = _hitBelow(down, layer);
    }
    _goOnOnPage(down);
    if (!isMouse(down.kind)) layer.restsAt = down.position;
  }

  /// A finger hands on no move: what lies there would go with it, as a list does, while it may still be a drag.
  void _goOnOnPage(PointerEvent event) {
    final press = _onPage[event.pointer]!;
    if (event is PointerUpEvent || event is PointerCancelEvent) {
      _onPage.remove(event.pointer);
      press.layer.restsAt = null;
    }
    if (event is PointerUpEvent) press.tapOutside?.call();
    // The pointers of Flutter count from 1 upwards. The binding has to know this one, or nobody could cancel it.
    final own = (event.original ?? event).copyWith(pointer: -event.pointer);
    press.layer.stepAside(
      () => switch (press.hits) {
        final hits? => GestureBinding.instance.dispatchEvent(own, hits),
        null => GestureBinding.instance.handlePointerEvent(own),
      },
    );
  }

  /// The finger drags the handle, and what lies there has lost it.
  void _leavePage() {
    for (final PointerDownEvent(:pointer, :kind, :position, :viewId) in [
      for (final press in _onPage.values) press.down,
    ]) {
      if (isMouse(kind)) continue;
      _goOnOnPage(
        PointerCancelEvent(
          pointer: pointer,
          kind: kind,
          position: position,
          viewId: viewId,
        ),
      );
    }
  }

  /// Flutter takes the focus from a text field for some presses outside, with their down. One beside a drop does so
  /// when it is lifted, because until then it may be a drag.
  late final Action<EditableTextTapOutsideIntent> _tapOutside =
      Action.overridable(
        defaultAction: _TapOutside((down, act) {
          final press = _onPage[-down.pointer];
          if (press == null || isMouse(down.kind)) return false;
          press.tapOutside = act;
          return true;
        }),
        context: context,
      );

  /// Gives a press on a handle to the text below it, if there is some.
  bool _pressText(PointerDownEvent down) {
    final event = down.original as PointerDownEvent? ?? down;
    final field =
        widget.surface.currentContext!.findRenderObject()! as RenderBox;
    final seen = placeIn(field, _overlay);
    if (seen == null ||
        !seen.seen.contains(_overlay.globalToLocal(event.position))) {
      return false;
    }
    final hits = BoxHitTestResult()
      ..addWithPaintTransform(
        transform: field.getTransformTo(null),
        position: event.position,
        hitTest: (hits, position) => field.hitTest(hits, position: position),
      );
    GestureBinding.instance.dispatchEvent(event, hits);
    return hits.path.isNotEmpty;
  }

  // What the buttons do.

  /// Does it for a press that began in [turn].
  void _press(SelectionDeed deed, Object turn) {
    if (turn == _deeds.turns.now && _showsToolbar) _do(deed);
  }

  /// Does it for the toolbar or for a screen reader.
  void _do(SelectionDeed deed) {
    switch (deed) {
      case SelectionDeed.cut || SelectionDeed.paste:
        hide();
      case SelectionDeed.copy:
        hideToolbar();
      case SelectionDeed.selectAll:
    }
    _deeds.act(deed);
  }

  late final _byKey = _deeds.byKeyIn(context);

  /// Shows the menu of the system, or takes it away, as things stand after the frame. The field has the focus for
  /// one frame longer than its node when it gets another one, and by then may have lost the keyboard.
  void _followSystemMenu() {
    if (!mounted) return;
    final editable = widget.editable.currentState!;
    final around = _view?.around;
    _usesSystemMenu &&
            _showsToolbar &&
            around != null &&
            editable.widget.focusNode.hasFocus
        ? _systemMenu.show(editable, around, _canAct)
        : _systemMenu.hide();
  }

  void _seen(SelectionView view) {
    if (!mounted || view == _view) return;
    final before = _view;
    _view = view;
    final isSame =
        before != null &&
        before.start == view.start &&
        before.end == view.end &&
        (before.around == null) == (view.around == null);
    // Where exactly it is concerns only the menu of the system.
    if (!isSame || _usesSystemMenu) _change();
  }

  @override
  Widget build(BuildContext context) {
    if (_systemMenu.isShown || _usesSystemMenu && _isOn) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        _followSystemMenu();
      });
    }
    final canAct = widget.hasFocus ? _canAct : const <SelectionDeed>[];
    final turn = _deeds.turns.now;
    VoidCallback? action(SelectionDeed deed) => canAct.contains(deed)
        ? () {
            if (turn == _deeds.turns.now) _do(deed);
          }
        : null;
    final child = Actions(
      actions: {..._byKey, EditableTextTapOutsideIntent: _tapOutside},
      child: widget.child,
    );
    return Semantics(
      onCut: action(SelectionDeed.cut),
      onCopy: action(SelectionDeed.copy),
      onPaste: action(SelectionDeed.paste),
      child: !_hasOverlay
          ? child
          : _isInFollower
          ? OverlayPortal(
              controller: _portal,
              overlayLocation: OverlayChildLocation.rootOverlay,
              overlayChildBuilder: _buildLayer,
              child: child,
            )
          // This one also draws the layer again in each frame that something moves the field in.
          : OverlayPortal.overlayChildLayoutBuilder(
              controller: _portal,
              overlayLocation: OverlayChildLocation.rootOverlay,
              overlayChildBuilder: (context, _) => _buildLayer(context),
              child: child,
            ),
    );
  }

  /// Whether a `CompositedTransformFollower` carries the field. Flutter then does not say where that stands while
  /// it lays out the page, and an `OverlayPortal` that asks fails.
  bool get _isInFollower =>
      context.findAncestorRenderObjectOfType<RenderFollowerLayer>() != null;

  RenderBox get _overlay =>
      Overlay.of(context, rootOverlay: true).context.findRenderObject()!
          as RenderBox;

  Widget _buildLayer(BuildContext context) {
    final editable = widget.editable.currentState;
    if (!_isOn || editable == null) return const SizedBox.shrink();
    final (:handleSize, :handleFill, :toolbarOffset, :toolbar) = widget.look;
    final safe = MediaQuery.viewPaddingOf(context);
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final view = _view;
    return TextFieldTapRegion(
      child: SelectionLayer(
        editable: editable.renderEditable,
        overlay: _overlay,
        // The keyboard covers the lower safe area.
        insets: safe.copyWith(bottom: math.max(safe.bottom, keyboard)),
        handleSize: handleSize,
        handleFill: handleFill,
        pressArea: toolbar.pressArea,
        gap: toolbarOffset,
        view: view,
        hasStart: _hasSelection && (view?.start ?? true),
        hasEnd: _hasSelection && (view?.end ?? true),
        toolbar: _showsToolbar && !_usesSystemMenu
            ? Listener(
                onPointerDown: (event) => _onTools.add(event.pointer),
                child: SelectionToolbar(
                  look: toolbar,
                  deeds: _canAct,
                  turn: _deeds.turns.now,
                  onPress: _press,
                ),
              )
            : null,
        onView: _seen,
        onDown: _goDownOnHandle,
        onFollow: _followOnHandle,
      ),
    );
  }
}

/// A press beside a drop, for what lies there.
class _PagePress {
  _PagePress(this.down, this.layer);

  final PointerDownEvent down;

  /// The one of the handle, which the press does not see.
  final RenderSelectionLayer layer;

  /// What it went down on, where this hands its events on by itself.
  HitTestResult? hits;

  /// What the field does about a press outside of it, once this is known to be one.
  VoidCallback? tapOutside;
}

/// Does what Flutter does, unless [waits] takes the press and does it later.
class _TapOutside extends Action<EditableTextTapOutsideIntent> {
  _TapOutside(this.waits);

  final bool Function(PointerDownEvent down, VoidCallback act) waits;

  @override
  void invoke(EditableTextTapOutsideIntent intent) {
    final ofFlutter = callingAction;
    void act() => ofFlutter?.invoke(intent);
    if (!waits(intent.pointerDownEvent, act)) act();
  }
}
