/// The handles and the toolbar of a text field: what brings them, what they do, and what takes them away.
library;

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'clipboard_watch.dart';
import 'panel_back.dart';
import 'selection_drag.dart';
import 'selection_layer.dart';
import 'selection_system_menu.dart';
import 'selection_toolbar.dart';
import 'selection_turn.dart';

/// What [SelectionTools] are drawn with. Its caller takes all of it from its look file.
typedef SelectionToolsLook = ({
  double handleSize,
  Color handleFill,

  /// Between the selection and the toolbar.
  double toolbarOffset,
  SelectionToolbarLook toolbar,
});

/// Stands around the [EditableText] in [child], and shows two handles and a toolbar for what a finger or a pen
/// has selected there. They stand in the overlay of the whole application and belong to the field: a press on
/// them takes no focus and is none outside of it.
///
/// The gestures of the field call [SelectionToolsState.show] and [SelectionToolsState.hide]. All else that takes
/// them away it finds out by itself: a tap elsewhere, a mouse, a key, another selection, the focus that goes.
/// While a finger is on the text or on a handle, and while something around the text scrolls, there is no toolbar.
///
/// On an iPhone that has a menu of its own for this, that stands in for the toolbar, unless the text is read
/// only.
class SelectionTools extends StatefulWidget {
  const SelectionTools({
    super.key,
    required this.look,
    required this.editable,
    required this.surface,
    required this.text,
    required this.hasFocus,
    required this.readOnly,
    required this.isObscured,
    required this.child,
  });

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

  /// Whether a finger has brought them and nothing has taken them away since.
  var _isOn = false;

  /// Whether the toolbar belongs to them, also while it is not to be seen.
  var _hasToolbar = false;

  /// What a press and an answer belong to.
  final _turns = SelectionTurns();

  late final _clipboard = ClipboardWatch(_answered);

  /// Whether it is known what can be pasted. No button comes later, under the finger.
  bool get _isKnown => widget.readOnly || _clipboard.isKnown;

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
      _clipboard.ask();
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
      _deeds.isNotEmpty;

  /// What can act on the text now.
  List<SelectionDeed> get _deeds {
    final SelectionTools(:text, :readOnly, :isObscured) = widget;
    final length = text.text.length;
    final isAll = _selection.start == 0 && _selection.end == length;
    return [
      if (_hasSelection && !isObscured) ...[
        if (!readOnly) SelectionDeed.cut,
        SelectionDeed.copy,
      ],
      if (!readOnly && _clipboard.hasText) SelectionDeed.paste,
      // Nothing could be done with a password that is read only.
      if (length > 0 && !isAll && !(readOnly && isObscured))
        SelectionDeed.selectAll,
    ];
  }

  @override
  void initState() {
    super.initState();
    widget.text.addListener(_textChanged);
    _watchClipboard();
  }

  void _watchClipboard() =>
      _clipboard.isOn = widget.hasFocus && !widget.readOnly;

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
    if (_isOn) _watchScrolls();
    _hasSystemMenu = SystemContextMenu.isSupported(context);
  }

  @override
  void didUpdateWidget(SelectionTools before) {
    super.didUpdateWidget(before);
    if (!widget.hasFocus && before.hasFocus) leave();
    if (widget.readOnly != before.readOnly ||
        widget.isObscured != before.isObscured) {
      _turns.leave();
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
    _clipboard.isOn = false;
    _back.release();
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
  void show() {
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
    _clipboard.ask();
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
    _drag.stop();
    _turns.next();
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
    _turns.leave();
    hide();
  }

  /// The application has set another text.
  void replaced() => _turns.leave();

  /// It is known what the clipboard holds, or it is asked anew.
  void _answered() {
    // At a caret where nothing can act there is nothing to take away again.
    if (_isOn && _isKnown && !_hasSelection && _deeds.isEmpty) return hide();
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
      _turns.next();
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

  /// A pointer goes down on the field.
  void goDown(PointerDownEvent event) {
    if (isMouse(event.kind)) return hide();
    if (!_fingers.add(event.pointer)) return;
    GestureBinding.instance.pointerRouter.addRoute(event.pointer, _onFinger);
    if (_isOn) _change();
  }

  void _onFinger(PointerEvent event) {
    if (event is! PointerUpEvent && event is! PointerCancelEvent) return;
    GestureBinding.instance.pointerRouter.removeRoute(event.pointer, _onFinger);
    _fingers.remove(event.pointer);
    if (_isOn) _change();
  }

  /// Hears of every pointer in the application, after what it went down on.
  void _onPointer(PointerEvent event) {
    final PointerEvent(:pointer, :position) = event;
    if (event is PointerDownEvent) {
      if (_fingers.contains(pointer) || _onTools.contains(pointer)) return;
      if (isMouse(event.kind)) return hide();
      _elsewhere[pointer] = position;
      _followBack();
    } else if (event is PointerMoveEvent) {
      // One that goes further scrolls the page, and that takes nothing away.
      final start = _elsewhere[pointer];
      if (start != null && (position - start).distance > kTouchSlop) {
        _elsewhere.remove(pointer);
        _followBack();
      }
    } else if (event is PointerUpEvent || event is PointerCancelEvent) {
      _onTools.remove(pointer);
      final isTap = _elsewhere.remove(pointer) != null;
      if (isTap) event is PointerUpEvent ? hide() : _followBack();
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

  // Back on Android.

  late final _back = PanelBack(hide);

  /// Has Back take them away while something is on the screen. A press elsewhere takes them away too and may well be
  /// on a button that leaves the page, which asks the page as Back does. So they do not keep that meanwhile.
  void _followBack() {
    if (defaultTargetPlatform != TargetPlatform.android) return;
    _isOn && _isSeen && _elsewhere.isEmpty
        ? _back.keep(
            routesAround(context),
            Overlay.of(context, rootOverlay: true),
          )
        : _back.release();
  }

  // The handles.

  late final _drag = HandleDrag(
    editable: () => widget.editable.currentState,
    onStart: _change,
    // The toolbar may have gone with a copy, and comes back for the new selection.
    onEnd: show,
  );

  /// A mouse means the text below the handle, and takes both of them away there.
  void _goDownOnHandle(PointerDownEvent event, {required bool isStart}) {
    if (isMouse(event.kind)) {
      _pressText(event);
      return;
    }
    _onTools.add(event.pointer);
    _drag.take(event, isStart: isStart);
  }

  /// A tap means the text below the handle too. Only now is it known to be one, so the text gets all of it at
  /// once, before this pointer leaves its recognizers and its arena.
  void _goUpOnHandle(PointerUpEvent event) {
    final down = _drag.tapOf(event);
    if (down == null) return;
    _drag.stop();
    if (!_pressText(down)) return;
    // As the binding does behind each press. What hears of every pointer gets this one twice, which changes
    // nothing: it is down already.
    GestureBinding.instance
      ..pointerRouter.route(down.original ?? down)
      ..gestureArena.close(down.pointer);
  }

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
    if (turn == _turns.now && _showsToolbar) _do(deed);
  }

  /// Does it for the toolbar or for a screen reader.
  void _do(SelectionDeed deed) {
    final editable = widget.editable.currentState!;
    const cause = SelectionChangedCause.toolbar;
    // One press does one thing. Another finger may let go of another button before the toolbar has gone.
    _turns.next();
    switch (deed) {
      case SelectionDeed.cut:
        hide();
        editable.cutSelection(cause);
        _clipboard.ask();
      case SelectionDeed.copy:
        hideToolbar();
        // On Android it takes the selection back too.
        editable.copySelection(cause);
        _clipboard.ask();
      case SelectionDeed.paste:
        hide();
        final turn = _turns.now;
        unawaited(_paste(cause, isLate: () => turn != _turns.now));
      case SelectionDeed.selectAll:
        editable.selectAll(cause);
    }
  }

  /// As `EditableTextState.pasteText`, which pastes into whatever stands there when the system answers, takes the
  /// focus back when the user has gone on, and fails when the field has gone.
  Future<void> _paste(
    SelectionChangedCause cause, {
    required bool Function() isLate,
  }) async {
    if (widget.readOnly || !_selection.isValid) return;
    final copied = await textInClipboard();
    if (copied == null || !mounted || isLate()) return;
    final TextEditingValue(:selection) = _value;
    if (!selection.isValid) return;
    widget.editable.currentState!.userUpdateTextEditingValue(
      _value
          .copyWith(selection: TextSelection.collapsed(offset: selection.end))
          .replaced(selection, copied),
      cause,
    );
  }

  /// What a key does with the clipboard. The user goes on before the system answers, so what a key pastes goes
  /// to where the caret is then.
  late final _keyDeeds = <Type, Action<Intent>>{
    PasteTextIntent: Action<PasteTextIntent>.overridable(
      defaultAction: CallbackAction<PasteTextIntent>(
        onInvoke: (intent) {
          final stay = _turns.stay;
          return _paste(intent.cause, isLate: () => stay != _turns.stay);
        },
      ),
      context: context,
    ),
    CopySelectionTextIntent: Action<CopySelectionTextIntent>.overridable(
      defaultAction: _CopyByKey(_clipboard.ask),
      context: context,
    ),
  };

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
        ? _systemMenu.show(editable, around, _deeds)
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
    _followBack();
    if (_systemMenu.isShown || _usesSystemMenu && _isOn) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        _followSystemMenu();
      });
    }
    final canAct = widget.hasFocus ? _deeds : const <SelectionDeed>[];
    final turn = _turns.now;
    VoidCallback? action(SelectionDeed deed) => canAct.contains(deed)
        ? () {
            if (turn == _turns.now) _do(deed);
          }
        : null;
    final child = Actions(actions: _keyDeeds, child: widget.child);
    return Semantics(
      onCut: action(SelectionDeed.cut),
      onCopy: action(SelectionDeed.copy),
      onPaste: action(SelectionDeed.paste),
      child: _isInFollower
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
                  deeds: _deeds,
                  turn: _turns.now,
                  onPress: _press,
                ),
              )
            : null,
        onView: _seen,
        onDown: _goDownOnHandle,
        onUp: _goUpOnHandle,
      ),
    );
  }
}

/// Copies or cuts as Flutter does, and says so.
class _CopyByKey extends Action<CopySelectionTextIntent> {
  _CopyByKey(this.onCopy);

  final VoidCallback onCopy;

  @override
  void invoke(CopySelectionTextIntent intent) {
    callingAction?.invoke(intent);
    onCopy();
  }
}
