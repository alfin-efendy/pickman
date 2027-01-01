/// The base of everything that opens above the page.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/presence.dart';
import '../theme/press_reach.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'field_scope.dart';
import 'input_group_scope.dart';
import 'moving_presence.dart';
import 'panel_back.dart';
import 'panel_focus.dart';
import 'panel_scope.dart';
import 'panel_stack.dart';
import 'press_gate.dart';
import 'trigger_place.dart';
import 'trigger_scope.dart';

/// What the builder of a [Panel] draws it with. Both places are in the coordinates that it draws in.
class PanelScene {
  const PanelScene._({
    required this.trigger,
    required this.window,
    required this.screen,
    required this.presence,
    required StackedPanel panel,
    required PanelFocus focus,
  }) : _panel = panel,
       _focus = focus;

  /// Where the trigger stands now, wherever the page has scrolled it.
  final Rect trigger;

  /// The window without its safe areas and without the on-screen keyboard.
  final Rect window;

  /// The whole window.
  final Rect screen;

  /// How far each of the moves is that the panel was given.
  final MovingPresence presence;

  final StackedPanel _panel;
  final PanelFocus _focus;

  /// For what scrolls in the panel. The keys move it unless a control inside takes them.
  ScrollController get scroll => _focus.scroll;
}

/// Shows a panel above the page while [open], and [trigger] where it stands itself.
///
/// It has all that the panels of the kit share, and draws nothing: its place in the [panelStack], the press
/// outside, Escape and Back, the focus and its return, the entrance and the exit. [builder] draws the panel
/// into the whole window, with a [PanelBody] around what the panel itself is.
///
/// It opens when [open] becomes true: then it moves, and takes the focus. One that comes onto the page and is
/// open already has been opened by nobody. It stands there at once, and the focus stays where it is.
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
    required this.firstFocus,
    required this.onTabPastEnd,
    required this.closesOutside,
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

  /// Which control has the focus first, once the panel is laid out. The panel itself has it when that gives
  /// none. Without this it leaves the focus where it is, as a tooltip does.
  final FocusNode? Function(PanelFocus focus)? firstFocus;

  /// What Tab does past the last control, and Shift+Tab before the first one. Without this the focus stays.
  final void Function(PanelFocus focus, {required bool forward})? onTabPastEnd;

  /// Whether a press outside closes it. One that is not modal lets the press through otherwise, to a panel
  /// below or to the page.
  final bool closesOutside;

  final Widget trigger;
  final Widget Function(BuildContext context, PanelScene scene) builder;

  @override
  State<Panel> createState() => _PanelState();
}

class _PanelState extends State<Panel>
    with SingleTickerProviderStateMixin, AutomaticKeepAliveClientMixin
    implements StackedPanel {
  late final _presence = MovingPresence(this, widget.moves)
    ..addListener(_moved);
  late final _controls = TriggerControls()..addListener(_controlsChanged);
  final _back = PanelBack();
  final _place = TriggerPlace();

  late final _focus = PanelFocus(
    name: widget.name,
    controls: _controls,
    close: askToClose,
    leaveAround: () {
      if (outer case final _PanelState outer) outer._goPastEnd(forward: true);
    },
  );

  var _portal = OverlayPortalController();
  Key? _portalKey;
  final _triggerKey = GlobalKey();
  final _bodyKey = GlobalKey();

  /// The first frame of one that opens under a panel of a later kind. The latter can only rise after the
  /// build, so until then this one is laid out, but neither painted nor pressed above it.
  var _waitsForOrder = false;

  /// Whether the panel stays where the trigger was, because no control is left in it.
  var _keepsPlace = false;

  /// What the user asked for last, until the next frame shows whether the application follows.
  bool? _asked;

  /// Whether a control has stood in the trigger, and whether the last one has gone since, or the page.
  var _hadControl = false;
  var _isTriggerGone = false;

  /// The overlay of the whole application, which it stands in.
  OverlayState? _overlay;
  bool _isMuted = false;

  /// The page or the dialog that it stands in, and those around that.
  List<ModalRoute<Object?>> _routes = const [];

  /// The panel that it stands in.
  PanelScope? _outer;

  /// The nearest state around it.
  State? _around;

  /// Whether it is open while the application does not say so.
  var _own = false;

  /// Whether it was open when it was built last.
  late bool _wasOpen = _isOpen;

  /// Whether it is there without having opened, and so has left the focus alone.
  var _wasThere = false;

  bool get _isOpen => widget.open ?? _own;

  bool get _wanted => _isOpen && !_isTriggerGone && _overlay != null;

  @override
  PanelKind get kind => widget.kind;

  @override
  bool get isModal => widget.isModal;

  @override
  bool get closesOutside => widget.closesOutside;

  @override
  bool get isCovered => _routes.any((route) => !route.isCurrent);

  @override
  StackedPanel? get outer => _outer?.panel;

  @override
  bool get hasFocus => _focus.scope.hasFocus;

  /// A list that builds only what is near its window keeps the row of an open panel.
  @override
  bool get wantKeepAlive => _presence.state != PresenceState.gone;

  @override
  bool isTrigger(FocusNode control) => _controls.contains(control);

  @override
  void askToClose() => _ask(false);

  @override
  void rise() => _afterFrame(() {
    if (_presence.isIn) _portal.show();
  });

  void _ask(bool open) {
    if (open == (_asked ?? _isOpen)) return;
    setState(() {
      _asked = open;
      _own = open;
    });
    widget.onOpenChange?.call(open);
  }

  void _pressTrigger(FocusNode control) {
    _focus.opener = control;
    _ask(!(_asked ?? _isOpen));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _overlay = Overlay.maybeOf(context, rootOverlay: true);
    _isMuted = !TickerMode.valuesOf(context).enabled;
    _around = context.findAncestorStateOfType<State>();
    _outer = PanelScope.maybeOf(context);
    _place.standIn(context);

    final routes = <ModalRoute<Object?>>[];
    BuildContext? at = context;
    while (at != null) {
      final route = ModalRoute.of(at);
      if (route != null) routes.add(route);
      at = route?.navigator?.context;
    }
    if (!listEquals(routes, _routes)) {
      _back.release();
      _watchPages(false);
      _routes = routes;
      _watchPages(true);
      if (_presence.isIn) _keepBack();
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

  /// A page that the user has left, or that is not to be seen, takes its trigger along, and so does a panel
  /// around it that leaves. The panel stands in the overlay of the whole application, which would go on
  /// showing it.
  void _checkPage() {
    final isLeft =
        !(_outer?.isIn ?? true) || _routes.any((page) => !page.isActive);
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
      _wasThere = _wasOpen;
      _showInOrder();
      _keepsPlace = false;
      final isNew = _presence.state == PresenceState.gone;
      _presence.enter();
      if (_wasThere && isNew) _presence.finish();
      panelStack.add(this);
      _keepBack();
      if (!_waitsForOrder) _wantFocus();
    } else {
      _presence.leave();
      panelStack.remove(this);
      _back.release();
      final leavesFocusAlone = _isTriggerGone;
      panelFocusTurn.leave(
        giveBack: () => _giveFocusBack(leavesFocusAlone),
        shut: () {
          if (mounted && !_presence.isIn) _focus.shut();
        },
      );
    }
  }

  void _showInOrder() {
    final others = panelStack.panels.where((one) => !one.isCovered);
    final wasLeaving = _portal.isShowing;
    if (!wasLeaving || others.any((one) => one.kind.index <= kind.index)) {
      // Only a new portal can rise during build. When it turns round above a neighbour, the trigger and
      // the body keep their keys, so neither loses its state when it moves into that portal.
      if (wasLeaving) _portalKey = UniqueKey();
      _portal = OverlayPortalController()..show();
      if (others.any((one) => one.kind.index > kind.index)) {
        _waitsForOrder = true;
        _afterFrame(() {
          setState(() => _waitsForOrder = false);
          _wantFocus();
        });
      }
    }
    // A neighbour may already have been told to rise this frame. Rise after it but before any that
    // the stack puts above this one.
    if (wasLeaving || others.isNotEmpty) rise();
  }

  void _moved() {
    if (_presence.state == PresenceState.gone) _removeIfGone();
  }

  void _removeIfGone() {
    if (_presence.state != PresenceState.gone || !_portal.isShowing) return;
    setState(_portal.hide);
    updateKeepAlive();
  }

  void _wantFocus() => panelFocusTurn.open(_takeFocus);

  void _takeFocus() {
    if (!mounted || !_presence.isIn || isCovered) return;
    // A panel opening underneath another one cannot take its keys. A tooltip takes none itself.
    final first = panelStack.panels.reversed
        .whereType<_PanelState>()
        .firstWhere(
          (one) => one == this || one._mayHaveKeys,
          orElse: () => this,
        );
    final takes = first == this && !_wasThere;
    _focus.enter(takes ? widget.firstFocus : null);
  }

  /// Whether one that opens below it leaves the focus to it.
  bool get _mayHaveKeys =>
      !isCovered && widget.firstFocus != null && (!_wasThere || hasFocus);

  void _giveFocusBack(bool leavesAlone) {
    if (!mounted || _presence.isIn) return;
    if (!leavesAlone && !isCovered) _focus.goBack();
  }

  void _goOn({required bool forward}) {
    if (!_focus.goOn(forward: forward)) _goPastEnd(forward: forward);
  }

  void _goPastEnd({required bool forward}) =>
      widget.onTabPastEnd?.call(_focus, forward: forward);

  late final _tabs = <Type, Action<Intent>>{
    NextFocusIntent: CallbackAction<NextFocusIntent>(
      onInvoke: (_) => _goOn(forward: true),
    ),
    PreviousFocusIntent: CallbackAction<PreviousFocusIntent>(
      onInvoke: (_) => _goOn(forward: false),
    ),
  };

  /// Tab goes from the trigger into a panel that is there without the focus. Any other key is for what stands
  /// around both.
  KeyEventResult _onKeyInTrigger(FocusNode node, KeyEvent event) {
    const tab = SingleActivator(LogicalKeyboardKey.tab);
    final goesIn =
        _presence.isIn &&
        widget.firstFocus != null &&
        (_controls.last?.hasPrimaryFocus ?? false) &&
        tab.accepts(event, HardwareKeyboard.instance);
    if (!goesIn) return KeyEventResult.ignored;
    _focus.enter(widget.firstFocus);
    return KeyEventResult.handled;
  }

  void _keepBack() {
    // A toast goes by itself, so Back is not for it.
    if (kind != PanelKind.toast) _back.keep(_routes, _overlay!);
  }

  void _goDown(PointerDownEvent event) {
    final hit = HitTestResult();
    WidgetsBinding.instance.hitTestInView(hit, event.position, event.viewId);
    // The trigger closes the panel itself.
    final trigger = _triggerKey.currentContext?.findRenderObject();
    final isWithin = hit.path.any(
      (entry) => switch (entry.target) {
        RenderMetaData(:final metaData) when metaData == this => true,
        final target => target == trigger,
      },
    );
    panelStack.goDown(event, this, isOutside: !isWithin);
    if (event.kind == PointerDeviceKind.mouse && _isOnGround(hit))
      _pressGround();
  }

  /// Whether a press meets the panel itself first, and no control in it, no Label and nothing that lies above it.
  bool _isOnGround(HitTestResult hit) {
    for (final HitTestEntry(:target) in hit.path) {
      if (target is RenderPressArea || target is RenderLeadsTo) return false;
      if (target case RenderMetaData(:final _PanelState metaData)) {
        return metaData == this;
      }
    }
    return false;
  }

  /// A text field gives the focus away with such a press, and to nobody. When that has happened, the panel takes it.
  void _pressGround() {
    if (widget.firstFocus == null) return;
    final before = FocusManager.instance.primaryFocus;
    _afterFrame(() {
      if (_presence.isIn && !isCovered) _focus.takePress(before);
    });
  }

  /// The trigger keeps all of its press area while the panel is open. What lies under the topmost panel is
  /// for that one to say.
  bool _leavesPress(RenderPressArea control) {
    if (panelStack.topForPress != this) return true;
    final trigger = _triggerKey.currentContext?.findRenderObject();
    RenderObject? at = control;
    while (at != null && at != trigger) {
      at = at.parent;
    }
    return at != null;
  }

  @override
  void dispose() {
    final wasOpen = _presence.isIn && _asked != false;
    panelStack.remove(this);
    _back.release();
    _watchPages(false);
    _presence.dispose();
    _controls.dispose();
    _focus.dispose();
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
    _wasOpen = _isOpen;
    super.build(context);
    if (_isMuted) _presence.finish();
    // One that is gone without a frame in which it moved.
    if (_presence.state == PresenceState.gone && _portal.isShowing) {
      _afterFrame(_removeIfGone);
    }
    final trigger = TriggerScope(
      expanded: _presence.isIn,
      onPress: _pressTrigger,
      controls: _controls,
      child: Focus(
        focusNode: _focus.place,
        includeSemantics: false,
        onKeyEvent: _onKeyInTrigger,
        child: KeyedSubtree(key: _triggerKey, child: widget.trigger),
      ),
    );
    if (_overlay == null) {
      if (_isOpen) _reportNoOverlay();
      return trigger;
    }
    return OverlayPortal.overlayChildLayoutBuilder(
      key: _portalKey,
      controller: _portal,
      overlayLocation: OverlayChildLocation.rootOverlay,
      overlayChildBuilder: _buildPanel,
      child: trigger,
    );
  }

  Widget _buildPanel(BuildContext context, OverlayChildLayoutInfo info) {
    if (_hadControl && _controls.isEmpty) _keepsPlace = true;
    _place.see(info, stays: _keepsPlace);
    return Offstage(
      key: _bodyKey,
      offstage: _waitsForOrder,
      child: ListenableBuilder(
        listenable: _place.moves,
        builder: (context, _) =>
            _drawPanel(context, Offset.zero & info.overlaySize),
      ),
    );
  }

  Widget _drawPanel(BuildContext context, Rect screen) {
    final safe = MediaQuery.viewPaddingOf(context);
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final scene = PanelScene._(
      trigger: _place.now,
      // The keyboard covers the lower safe area.
      window: safe
          .copyWith(bottom: math.max(safe.bottom, keyboard))
          .deflateRect(screen),
      screen: screen,
      presence: _presence,
      panel: this,
      focus: _focus,
    );
    final isIn = _presence.isIn;
    return IgnorePointer(
      ignoring: !isIn,
      child: PressWatch(
        onDown: _goDown,
        leaves: _leavesPress,
        child: ExcludeSemantics(
          excluding: !isIn,
          child: Actions(
            actions: _tabs,
            child: FocusScope.withExternalFocusNode(
              focusScopeNode: _focus.scope,
              child: PanelScope(
                panel: this,
                isIn: isIn,
                // What is said to the trigger is not meant for what stands in the panel.
                child: FieldScope(
                  child: InputGroupScope.none(
                    child: PressGate.none(
                      child: TriggerScope.none(
                        child: Builder(
                          builder: (context) => widget.builder(context, scene),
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
  Widget build(BuildContext context) {
    final reduced = PmTheme.of(context).reduced;
    return Focus(
      focusNode: scene._focus.self,
      includeSemantics: false,
      onKeyEvent: (_, event) => scene._focus.scrollBy(event, reduced: reduced),
      child: ListenableBuilder(
        listenable: scene._focus.self,
        builder: (context, child) => Semantics(
          container: true,
          focusable: true,
          focused: scene._focus.self.hasPrimaryFocus,
          child: child,
        ),
        child: Semantics.fromProperties(
          explicitChildNodes: true,
          properties: semantics,
          child: MetaData(
            metaData: scene._panel,
            behavior: HitTestBehavior.opaque,
            // The theme may stand below the overlay, and its reach with it.
            child: PressReach(child: child),
          ),
        ),
      ),
    );
  }
}
