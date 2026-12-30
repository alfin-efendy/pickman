/// The base of everything that opens above the page.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/presence.dart';
import '../theme/press_reach.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'field_scope.dart';
import 'moving_presence.dart';
import 'panel_stack.dart';
import 'trigger_scope.dart';

/// What the builder of a [Panel] draws it with. Both places are in the coordinates that it draws in.
class PanelScene {
  const PanelScene._({
    required this.trigger,
    required this.window,
    required this.presence,
    required FocusNode focus,
  }) : _focus = focus;

  /// Where the trigger stands now, wherever the page has scrolled it.
  final Rect trigger;

  /// The window down to the on-screen keyboard.
  final Rect window;

  /// How far each of the moves is that the panel was given.
  final MovingPresence presence;

  final FocusNode _focus;
}

/// Shows a panel above the page while [open], and [trigger] where it stands itself.
///
/// It has all that the panels of the kit share, and draws nothing: its place in the [panelStack], the press
/// outside, Escape and Back, the focus and its return, the entrance and the exit. [builder] draws the panel
/// into the whole window, with a [PanelBody] around what the panel itself is.
///
/// Whatever closes it asks the application with [onOpenChange]. When that gives [open] and does not follow, it
/// stays as it is, unless its trigger has gone.
class Panel extends StatefulWidget {
  const Panel({
    super.key,
    required this.name,
    required this.open,
    required this.onOpenChange,
    this.kind = PanelKind.panel,
    this.isModal = false,
    required this.moves,
    required this.trigger,
    required this.builder,
  });

  /// What a report calls it, such as `PmPopover "Settings"`.
  final String name;

  /// Null leaves it to the panel, which then starts closed and does what the user asks for.
  final bool? open;

  /// Is told what the user asks for, whoever holds [open].
  final ValueChanged<bool>? onOpenChange;
  final PanelKind kind;

  /// Whether the [panelStack] says that the rest of the page takes no input.
  final bool isModal;

  /// What of it moves, by the names that [builder] asks the presence for.
  final Map<Object, PresenceMove> moves;

  final Widget trigger;
  final Widget Function(BuildContext context, PanelScene scene) builder;

  @override
  State<Panel> createState() => _PanelState();
}

class _PanelState extends State<Panel>
    with SingleTickerProviderStateMixin
    implements StackedPanel {
  late final _presence = MovingPresence(this, widget.moves)
    ..addListener(_moved);
  late final _controls = TriggerControls()..addListener(_controlsChanged);
  late final _back = _BackEntry();
  late final _outside = _PressOutside(debugOwner: this)..onPress = askToClose;

  /// Around all that stands in the panel. Tab stops at its ends, and does not come in from the page.
  late final _scope = FocusScopeNode(
    debugLabel: widget.name,
    skipTraversal: true,
    traversalEdgeBehavior: TraversalEdgeBehavior.stop,
    onKeyEvent: (_, event) => panelStack.onKey(event),
  );

  /// The panel itself, for one without a control.
  final _self = FocusNode(skipTraversal: true);

  var _portal = OverlayPortalController();
  final _triggerKey = GlobalKey();

  /// Where the trigger was seen last, and whether the panel stays there because no control is left in it.
  Rect? _place;
  var _keepsPlace = false;

  /// The control that opened it.
  FocusNode? _opener;

  /// What the user asked for last, until the next frame shows whether the application follows.
  bool? _asked;

  /// Whether a control has stood in the trigger, and whether the last one has gone since, or the page.
  var _hadControl = false;
  var _isTriggerGone = false;

  bool _hasOverlay = false;
  bool _isMuted = false;

  /// The page or the dialog that it stands in, and those around that.
  List<ModalRoute<Object?>> _routes = const [];

  /// The nearest state around it.
  State? _around;

  /// Whether it is open while the application does not say so.
  var _own = false;

  bool get _isOpen => widget.open ?? _own;

  bool get _wanted => _isOpen && !_isTriggerGone && _hasOverlay;

  @override
  PanelKind get kind => widget.kind;

  @override
  bool get isModal => widget.isModal;

  @override
  bool get isCovered => _routes.any((route) => !route.isCurrent);

  @override
  bool get hasFocus => _scope.hasFocus;

  @override
  void askToClose() => _ask(false);

  void _ask(bool open) {
    if (open == (_asked ?? _isOpen)) return;
    setState(() {
      _asked = open;
      _own = open;
    });
    widget.onOpenChange?.call(open);
  }

  void _pressTrigger(FocusNode control) {
    _opener = control;
    _ask(!(_asked ?? _isOpen));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _hasOverlay = Overlay.maybeOf(context, rootOverlay: true) != null;
    _isMuted = !TickerMode.valuesOf(context).enabled;
    _around = context.findAncestorStateOfType<State>();

    final routes = <ModalRoute<Object?>>[];
    BuildContext? at = context;
    while (at != null) {
      final route = ModalRoute.of(at);
      if (route != null) routes.add(route);
      at = route?.navigator?.context;
    }
    if (!listEquals(routes, _routes)) {
      _leaveBack();
      _watchPages(false);
      _routes = routes;
      _watchPages(true);
      if (_presence.isIn) _joinBack();
    }

    _checkPage();
  }

  @override
  void didUpdateWidget(Panel before) {
    super.didUpdateWidget(before);
    // Without a word of the application it goes on from what that said last.
    if (widget.open == null) _own = before.open ?? _own;
    if (!_isOpen) {
      _hadControl = !_controls.isEmpty;
      _isTriggerGone = false;
    }
    _checkPage();
  }

  /// A page says nothing by itself when the user leaves it, only its animation turns round.
  void _watchPages(bool watches) {
    for (final ModalRoute(:animation) in _routes) {
      watches
          ? animation?.addStatusListener(_pageMoves)
          : animation?.removeStatusListener(_pageMoves);
    }
  }

  void _pageMoves(AnimationStatus status) {
    if (_routes.every((page) => page.isActive)) return;
    _afterFrame(() => setState(_checkPage));
  }

  void _reportNoOverlay() {
    report(
      widget.name,
      'there is no Overlay above it, so it cannot open. A Navigator brings one, and so does Overlay.wrap.',
    );
  }

  /// A page that the user has left, or that is not to be seen, takes its trigger along. The panel stands in
  /// the overlay of the whole application, which would go on showing it.
  void _checkPage() {
    final isLeft = _routes.any((page) => !page.isActive);
    final isCoveredWithin = _routes.length > 1 && !_routes.first.isCurrent;
    if (isLeft || isCoveredWithin || !Visibility.of(context)) {
      _loseTrigger();
    } else if (!_hadControl || !_controls.isEmpty) {
      _isTriggerGone = false;
    }
  }

  void _controlsChanged() {
    if (!_controls.isEmpty) {
      _hadControl = true;
      if (_isTriggerGone) _afterFrame(() => setState(_checkPage));
    } else {
      // In the same frame, another one may take its place.
      _afterFrame(() {
        if (_controls.isEmpty) setState(_loseTrigger);
      });
    }
  }

  /// Closes the panel without the application, which is told once.
  void _loseTrigger() {
    if (_isTriggerGone) return;
    _isTriggerGone = true;
    if (!_isOpen || !_presence.isIn || _asked == false) return;
    _own = false;
    _afterFrame(() {
      if (widget.open ?? true) widget.onOpenChange?.call(false);
    });
  }

  void _afterFrame(VoidCallback run) => SchedulerBinding.instance
    ..addPostFrameCallback((_) {
      if (mounted) run();
    })
    ..ensureVisualUpdate();

  /// Enters or leaves, as the application wants it in this frame.
  void _follow() {
    if (_wanted == _presence.isIn) return;
    if (_wanted) {
      if (_portal.isShowing) {
        // It was on its way out. It comes above what has opened since.
        _afterFrame(() {
          if (_presence.isIn) _portal.show();
        });
      } else {
        // Only a new one can be shown while the page is built.
        _portal = OverlayPortalController()..show();
      }
      _keepsPlace = false;
      _presence.enter();
      panelStack.add(this);
      _joinBack();
      _afterFrame(_takeFocus);
    } else {
      _presence.leave();
      panelStack.remove(this);
      _leaveBack();
      final leavesFocusAlone = _isTriggerGone;
      _afterFrame(() => _giveFocusBack(leavesFocusAlone));
    }
  }

  void _moved() {
    if (_presence.state == PresenceState.gone) _removeIfGone();
  }

  void _removeIfGone() {
    if (_presence.state == PresenceState.gone && _portal.isShowing) {
      setState(_portal.hide);
    }
  }

  void _takeFocus() {
    final inside = _scope.context;
    if (!_presence.isIn || isCovered || inside == null) return;
    _scope.canRequestFocus = true;
    final policy =
        FocusTraversalGroup.maybeOf(inside) ?? ReadingOrderTraversalPolicy();
    final first = policy.findFirstFocus(_scope, ignoreCurrentFocus: true);
    (first == null || first == _scope ? _self : first).requestFocus();
  }

  void _giveFocusBack(bool leavesAlone) {
    if (_presence.isIn) return;
    if (_scope.hasFocus && !leavesAlone && !isCovered) _home?.requestFocus();
    // The focus moves at the end of this turn. What is left of it in the panel goes to the page then.
    Future.microtask(() {
      if (mounted && !_presence.isIn) _scope.canRequestFocus = false;
    });
  }

  /// The control that the focus goes back to.
  FocusNode? get _home => switch (_opener) {
    final opener? when _controls.contains(opener) => opener,
    _ => _controls.first,
  };

  /// Tab goes on in the panel. Past its end it closes the panel and goes on after the trigger, and before its
  /// start to the trigger itself.
  void _goOn({required bool forward}) {
    final now = FocusManager.instance.primaryFocus;
    if (now == null) return;
    if (forward ? now.nextFocus() : now.previousFocus()) return;
    final home = _home;
    home?.requestFocus();
    if (forward) home?.nextFocus();
    askToClose();
  }

  late final _tabs = <Type, Action<Intent>>{
    NextFocusIntent: CallbackAction<NextFocusIntent>(
      onInvoke: (_) => _goOn(forward: true),
    ),
    PreviousFocusIntent: CallbackAction<PreviousFocusIntent>(
      onInvoke: (_) => _goOn(forward: false),
    ),
  };

  var _hearsBack = false;

  void _joinBack() {
    if (_hearsBack) return;
    _hearsBack = true;
    for (final route in _routes) {
      route.registerPopEntry(_back);
    }
    if (_routes.isEmpty) _tellBack(true);
  }

  void _leaveBack() {
    if (!_hearsBack) return;
    _hearsBack = false;
    for (final route in _routes) {
      route.unregisterPopEntry(_back);
    }
    if (_routes.isEmpty && panelStack.panels.isEmpty) _tellBack(false);
  }

  /// Android asks an application for Back only when it wants to hear of it. A route says so by itself.
  void _tellBack(bool wantsBack) => _afterFrame(
    () => NavigationNotification(canHandlePop: wantsBack).dispatch(context),
  );

  void _goDown(PointerDownEvent event) {
    if (panelStack.top != this || panelStack.hasTaken(event.pointer)) return;
    // The trigger closes the panel itself.
    final hit = HitTestResult();
    WidgetsBinding.instance.hitTestInView(hit, event.position, event.viewId);
    final trigger = _triggerKey.currentContext?.findRenderObject();
    if (hit.path.any((entry) => entry.target == trigger)) return;
    panelStack.take(event.pointer);
    _outside.addPointer(event);
  }

  @override
  void dispose() {
    final wasOpen = _presence.isIn && _asked != false;
    panelStack.remove(this);
    if (_hearsBack) {
      for (final route in _routes) {
        route.unregisterPopEntry(_back);
      }
    }
    _watchPages(false);
    _presence.dispose();
    _controls.dispose();
    _outside.dispose();
    _scope.dispose();
    _self.dispose();
    if (wasOpen) _tellThatItWent(widget.onOpenChange, _around);
    super.dispose();
  }

  /// The application has taken the panel away with its trigger. It is told so while what stands around the
  /// panel is still there. When that has gone too, nobody is left who could hear it.
  static void _tellThatItWent(ValueChanged<bool>? tell, State? around) {
    if (tell == null) return;
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (around?.mounted ?? true) tell(false);
    });
  }

  @override
  Widget build(BuildContext context) {
    _asked = null;
    _presence.reduced = PmTheme.of(context).reduced;
    _follow();
    if (_isMuted) _presence.finish();
    // One that is gone without a frame in which it moved.
    if (_presence.state == PresenceState.gone && _portal.isShowing) {
      _afterFrame(_removeIfGone);
    }
    final trigger = TriggerScope(
      expanded: _presence.isIn,
      onPress: _pressTrigger,
      controls: _controls,
      child: KeyedSubtree(key: _triggerKey, child: widget.trigger),
    );
    if (!_hasOverlay) {
      if (_isOpen) _reportNoOverlay();
      return trigger;
    }
    return OverlayPortal.overlayChildLayoutBuilder(
      controller: _portal,
      overlayLocation: OverlayChildLocation.rootOverlay,
      overlayChildBuilder: _buildPanel,
      child: trigger,
    );
  }

  Widget _buildPanel(BuildContext context, OverlayChildLayoutInfo info) {
    if (_hadControl && _controls.isEmpty) _keepsPlace = true;
    if (_place == null || !_keepsPlace) {
      _place = MatrixUtils.transformRect(
        info.childPaintTransform,
        Offset.zero & info.childSize,
      );
    }
    final Size(:width, :height) = info.overlaySize;
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final scene = PanelScene._(
      trigger: _place!,
      window: Rect.fromLTRB(0, 0, width, height - keyboard),
      presence: _presence,
      focus: _self,
    );
    final isIn = _presence.isIn;
    return IgnorePointer(
      ignoring: !isIn,
      child: Stack(
        fit: StackFit.expand,
        children: [
          // It hears of a press outside, and lets the page scroll.
          Listener(
            behavior: HitTestBehavior.translucent,
            onPointerDown: _goDown,
          ),
          ExcludeSemantics(
            excluding: !isIn,
            child: Actions(
              actions: _tabs,
              child: FocusScope.withExternalFocusNode(
                focusScopeNode: _scope,
                // What is said to the trigger is not meant for what stands in the panel.
                child: FieldScope(
                  child: TriggerScope.none(
                    child: Builder(
                      builder: (context) => widget.builder(context, scene),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The panel itself in what a [Panel] draws, without a scrim: its role and its name in [semantics], and the
/// place that takes the focus when nothing in it can. A press on it reaches nothing below.
class PanelBody extends StatelessWidget {
  const PanelBody({
    super.key,
    required this.scene,
    required this.semantics,
    required this.child,
  });

  final PanelScene scene;
  final SemanticsProperties semantics;
  final Widget child;

  @override
  Widget build(BuildContext context) => Focus(
    focusNode: scene._focus,
    includeSemantics: false,
    child: ListenableBuilder(
      listenable: scene._focus,
      builder: (context, child) => Semantics(
        container: true,
        focusable: true,
        focused: scene._focus.hasPrimaryFocus,
        child: child,
      ),
      child: Semantics.fromProperties(
        explicitChildNodes: true,
        properties: semantics,
        child: MetaData(
          behavior: HitTestBehavior.opaque,
          // The theme may stand below the overlay, and its reach with it.
          child: PressReach(child: child),
        ),
      ),
    ),
  );
}

/// Keeps a route from being left by Back, which closes the topmost panel instead.
class _BackEntry extends PopEntry<Object?> {
  @override
  final canPopNotifier = const _Never();

  @override
  void onPopInvokedWithResult(bool didPop, Object? result) {
    if (!didPop) panelStack.goBack();
  }
}

class _Never implements ValueListenable<bool> {
  const _Never();

  @override
  bool get value => false;

  @override
  void addListener(VoidCallback listener) {}

  @override
  void removeListener(VoidCallback listener) {}
}

/// A press outside a panel, wherever it ends. A mouse means it when it goes down. A finger means it when it
/// lifts, because until then it may begin to scroll the page. Nothing else gets the press.
class _PressOutside extends PrimaryPointerGestureRecognizer {
  _PressOutside({super.debugOwner})
    : super(
        // Before anything on the page takes it for a long press: that waits as long, and began later.
        deadline: kLongPressTimeout,
        preAcceptSlopTolerance: null,
        postAcceptSlopTolerance: null,
        allowedButtonsFilter: _every,
      );

  static bool _every(int buttons) => true;

  VoidCallback? onPress;

  static bool _isMouse(PointerEvent event) =>
      event.kind == PointerDeviceKind.mouse;

  @override
  void addAllowedPointer(PointerDownEvent event) {
    super.addAllowedPointer(event);
    if (!_isMouse(event)) return;
    resolve(GestureDisposition.accepted);
    onPress?.call();
  }

  @override
  void handlePrimaryPointer(PointerEvent event) {
    if (event is PointerCancelEvent) {
      resolve(GestureDisposition.rejected);
    } else if (event is PointerUpEvent && !_isMouse(event)) {
      resolve(GestureDisposition.accepted);
      onPress?.call();
    }
  }

  @override
  void didExceedDeadline() => resolve(GestureDisposition.accepted);

  @override
  String get debugDescription => 'press outside a panel';
}
