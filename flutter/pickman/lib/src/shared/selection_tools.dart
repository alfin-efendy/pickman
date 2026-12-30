/// The handles and the toolbar of a text field: what brings them, what they do, and what takes them away.
library;

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'selection_layer.dart';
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
    required this.text,
    required this.hasFocus,
    required this.readOnly,
    required this.isObscured,
    required this.child,
  });

  final SelectionToolsLook look;
  final GlobalKey<EditableTextState> editable;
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

  /// Counts how often they came, for an answer of the clipboard that comes too late.
  var _turn = 0;

  /// Whether it is known what the clipboard holds. No button comes later, under the finger.
  var _isClipboardKnown = false;

  /// What the layer saw last. Null until it has looked.
  SelectionView? _view;

  /// The fingers on the text.
  final _fingers = <int>{};

  late var _selection = widget.text.selection;

  /// What scrolls the text: the field itself, and everything around it.
  List<ScrollableState> _around = const [];
  List<ScrollPosition> _scrolls = const [];

  /// Whether the system has a menu for this, which then stands in for the toolbar. It has none for a text that
  /// is read only.
  bool get _usesSystemMenu => _hasSystemMenu && !widget.readOnly;
  var _hasSystemMenu = false;
  SystemContextMenuController? _systemMenu;

  /// Whether the toolbar is there, or would be if it were not for a finger or a scroll.
  bool get hasToolbar => _isOn && _hasToolbar;

  bool get _hasSelection => _selection.isValid && !_selection.isCollapsed;

  bool get _showsToolbar =>
      hasToolbar &&
      _isClipboardKnown &&
      _fingers.isEmpty &&
      !_isDragging &&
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
      if (!readOnly && _canPaste) SelectionDeed.paste,
      // Nothing could be done with a password that is read only.
      if (length > 0 && !isAll && !(readOnly && isObscured))
        SelectionDeed.selectAll,
    ];
  }

  bool get _canPaste =>
      widget.editable.currentState?.clipboardStatus.value ==
      ClipboardStatus.pasteable;

  @override
  void initState() {
    super.initState();
    widget.text.addListener(_textChanged);
  }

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
    if (!widget.hasFocus && before.hasFocus) hide();
    // Nobody has asked while nothing could be pasted. The menu of the system needs the keyboard too, which
    // comes back with the next frame.
    if (_isOn && before.readOnly && !widget.readOnly) {
      unawaited(_askClipboard());
    }
  }

  @override
  void dispose() {
    widget.text.removeListener(_textChanged);
    _stop();
    FocusManager.instance.removeEarlyKeyEventHandler(_onKey);
    for (final pointer in _fingers) {
      GestureBinding.instance.pointerRouter.removeRoute(pointer, _onFinger);
    }
    _systemMenu?.dispose();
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
    if (!wasOn) {
      _view = null;
      FocusManager.instance.addEarlyKeyEventHandler(_onKey);
      GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
      widget.editable.currentState!.clipboardStatus.addListener(_change);
    }
    _watchScrolls();
    unawaited(_askClipboard());
    _change();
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
    _systemMenu?.hide();
    _change();
  }

  void _stop() {
    if (!_isOn) return;
    _isOn = _hasToolbar = _isDragging = false;
    _elsewhere.clear();
    _onTools.clear();
    _systemMenu?.hide();
    if (!_isEscapeDown) {
      FocusManager.instance.removeEarlyKeyEventHandler(_onKey);
    }
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
    widget.editable.currentState?.clipboardStatus.removeListener(_change);
    for (final scroll in _scrolls) {
      scroll.isScrollingNotifier.removeListener(_change);
    }
    _scrolls = const [];
  }

  /// Asks whether there is a text to paste. It reads none.
  Future<void> _askClipboard() async {
    final turn = ++_turn;
    _isClipboardKnown = false;
    if (!widget.readOnly) {
      // It reports an error itself, and then holds nothing that can be pasted.
      await widget.editable.currentState!.clipboardStatus.update();
      if (turn != _turn || !_isOn || !mounted) return;
    }
    _isClipboardKnown = true;
    // At a caret where nothing can act there is nothing to take away again.
    if (!_hasSelection && _deeds.isEmpty) return hide();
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
    final before = _selection;
    _selection = widget.text.selection;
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

  static bool _isMouse(PointerEvent event) =>
      event.kind == PointerDeviceKind.mouse ||
      event.kind == PointerDeviceKind.trackpad;

  /// A pointer goes down on the field.
  void goDown(PointerDownEvent event) {
    if (_isMouse(event)) return hide();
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
      if (_isMouse(event)) return hide();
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

  late final _drag = _HandleDrag(debugOwner: this)
    ..dragStartBehavior = DragStartBehavior.down
    ..onStart = _startDrag
    ..onUpdate = _moveEnd
    ..onEnd = ((_) => _endDrag())
    ..onCancel = _endDrag;

  var _isDragging = false;
  var _dragsStart = false;

  /// From the middle of the line at the end that is dragged to the finger.
  var _grip = Offset.zero;

  void _takeHandle(PointerDownEvent event, {required bool isStart}) {
    if (!_drag.isFree) return;
    _dragsStart = isStart;
    _drag.addPointer(event);
  }

  /// The middle of the line at the end of the selection that is dragged, in the coordinates of the text.
  Offset _middleAtEnd(RenderEditable text) {
    final ends = text.getEndpointsForSelection(widget.text.selection);
    final end = _dragsStart ? ends.first : ends.last;
    return end.point - Offset(0, text.preferredLineHeight / 2);
  }

  void _startDrag(DragStartDetails details) {
    if (!_isOn || !_hasSelection) return;
    final text = widget.editable.currentState!.renderEditable;
    _grip = details.globalPosition - text.localToGlobal(_middleAtEnd(text));
    final TextSelection(:start, :end) = _selection;
    _isDragging = true;
    // The end that moves is the extent, which the field keeps in view.
    widget.text.selection = TextSelection(
      baseOffset: _dragsStart ? end : start,
      extentOffset: _dragsStart ? start : end,
    );
    _change();
  }

  void _moveEnd(DragUpdateDetails details) {
    if (!_isDragging) return;
    final editable = widget.editable.currentState!;
    final text = editable.renderEditable;
    final now = _middleAtEnd(text);
    final to = text.globalToLocal(details.globalPosition - _grip);
    // It changes the line only after a whole one, because a finger that goes along a line goes up and down too.
    final isInLine = (to.dy - now.dy).abs() < text.preferredLineHeight;
    final found = text.getPositionForPoint(
      text.localToGlobal(Offset(to.dx, isInLine ? now.dy : to.dy)),
    );
    // One letter at least stays selected, on whichever side of the end that stays.
    if (found.offset == _selection.baseOffset) return;
    if (found.offset == _selection.extentOffset) return;
    _dragsStart = found.offset < _selection.baseOffset;
    editable.userUpdateTextEditingValue(
      editable.textEditingValue.copyWith(
        selection: _selection.copyWith(
          extentOffset: found.offset,
          affinity: found.affinity,
        ),
      ),
      SelectionChangedCause.drag,
    );
  }

  void _endDrag() {
    if (!_isDragging) return;
    _isDragging = false;
    _change();
  }

  // What the buttons do.

  void _press(SelectionDeed deed) {
    // A second finger may let go of another button before the toolbar has gone.
    if (_showsToolbar) _do(deed);
  }

  /// Does it for the toolbar or for a screen reader.
  void _do(SelectionDeed deed) {
    final editable = widget.editable.currentState!;
    const cause = SelectionChangedCause.toolbar;
    switch (deed) {
      case SelectionDeed.cut:
        hide();
        editable.cutSelection(cause);
      case SelectionDeed.copy:
        hideToolbar();
        // On Android it takes the selection back too.
        editable.copySelection(cause);
      case SelectionDeed.paste:
        hide();
        unawaited(_paste(editable));
      case SelectionDeed.selectAll:
        editable.selectAll(cause);
    }
  }

  /// As `EditableTextState.pasteText`, which takes the focus back when the user has gone on before the system
  /// answers, and fails when the field has gone.
  Future<void> _paste(EditableTextState editable) async {
    final String? copied;
    try {
      copied = (await Clipboard.getData(Clipboard.kTextPlain))?.text;
    } catch (exception, stack) {
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: exception,
          stack: stack,
          library: 'pickman',
          context: ErrorDescription('while pasting a text'),
        ),
      );
      return;
    }
    if (copied == null || !mounted || !widget.hasFocus || widget.readOnly) {
      return;
    }
    final value = editable.textEditingValue;
    final TextEditingValue(:selection) = value;
    if (!selection.isValid) return;
    editable.userUpdateTextEditingValue(
      value
          .copyWith(selection: TextSelection.collapsed(offset: selection.end))
          .replaced(selection, copied),
      SelectionChangedCause.toolbar,
    );
  }

  /// Shows the menu of the system, or takes it away.
  void _followSystemMenu() {
    if (!mounted) return;
    final around = _view?.around;
    if (!_usesSystemMenu || !_showsToolbar || around == null) {
      _systemMenu?.hide();
      return;
    }
    final editable = widget.editable.currentState!;
    final words = WidgetsLocalizations.of(context);
    final menu = _systemMenu ??= SystemContextMenuController(
      onSystemHide: () {
        _hasToolbar = false;
        _change();
      },
    );
    unawaited(
      menu.showWithItems(around, [
        for (final deed in _deeds)
          switch (deed) {
            SelectionDeed.cut => const IOSSystemContextMenuItemCut(),
            SelectionDeed.copy => const IOSSystemContextMenuItemCopy(),
            SelectionDeed.paste => const IOSSystemContextMenuItemPaste(),
            SelectionDeed.selectAll =>
              const IOSSystemContextMenuItemSelectAll(),
          }.getData(words),
        if (editable.lookUpEnabled)
          const IOSSystemContextMenuItemLookUp().getData(words),
        if (editable.searchWebEnabled)
          const IOSSystemContextMenuItemSearchWeb().getData(words),
        if (editable.shareEnabled)
          const IOSSystemContextMenuItemShare().getData(words),
      ]),
    );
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
    if (_hasSystemMenu && (_isOn || _systemMenu != null)) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        _followSystemMenu();
      });
    }
    final canAct = widget.hasFocus ? _deeds : const <SelectionDeed>[];
    VoidCallback? action(SelectionDeed deed) =>
        canAct.contains(deed) ? () => _do(deed) : null;
    return Semantics(
      onCut: action(SelectionDeed.cut),
      onCopy: action(SelectionDeed.copy),
      onPaste: action(SelectionDeed.paste),
      child: OverlayPortal.overlayChildLayoutBuilder(
        controller: _portal,
        overlayLocation: OverlayChildLocation.rootOverlay,
        overlayChildBuilder: _buildLayer,
        child: widget.child,
      ),
    );
  }

  Widget _buildLayer(BuildContext context, OverlayChildLayoutInfo info) {
    final editable = widget.editable.currentState;
    if (!_isOn || editable == null) return const SizedBox.shrink();
    final (:handleSize, :handleFill, :toolbarOffset, :toolbar) = widget.look;
    final safe = MediaQuery.viewPaddingOf(context);
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final view = _view;
    return TextFieldTapRegion(
      child: Listener(
        onPointerDown: (event) => _onTools.add(event.pointer),
        child: SelectionLayer(
          editable: editable.renderEditable,
          overlay: Overlay.of(
            this.context,
            rootOverlay: true,
          ).context.findRenderObject()!,
          // The keyboard covers the lower safe area.
          window: safe
              .copyWith(bottom: math.max(safe.bottom, keyboard))
              .deflateRect(Offset.zero & info.overlaySize),
          handleSize: handleSize,
          handleFill: handleFill,
          pressArea: toolbar.pressArea,
          gap: toolbarOffset,
          view: view,
          hasStart: _hasSelection && (view?.start ?? true),
          hasEnd: _hasSelection && (view?.end ?? true),
          toolbar: _showsToolbar && !_usesSystemMenu
              ? SelectionToolbar(look: toolbar, deeds: _deeds, onPress: _press)
              : null,
          onView: _seen,
          onHandle: _takeHandle,
        ),
      ),
    );
  }
}

/// Takes a handle as soon as a finger is on it, so that nothing below it gets the drag. One finger at a time.
class _HandleDrag extends PanGestureRecognizer {
  _HandleDrag({super.debugOwner});

  /// Whether no finger drags.
  var isFree = true;

  @override
  void addAllowedPointer(PointerDownEvent event) {
    super.addAllowedPointer(event);
    isFree = false;
    resolve(GestureDisposition.accepted);
  }

  @override
  void didStopTrackingLastPointer(int pointer) {
    super.didStopTrackingLastPointer(pointer);
    isFree = true;
  }
}
