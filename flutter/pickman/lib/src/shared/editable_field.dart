/// What an Input and a Textarea share: a text that the user edits, which belongs to the application.
library;

import 'dart:async';
import 'dart:ui' show BoxHeightStyle;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../theme/press_reach.dart';
import '../theme/theme.dart';
import 'caret.dart';
import 'enter_repeats.dart';
import 'entry_report.dart';
import 'field_scope.dart';
import 'input_group_scope.dart';
import 'label_name.dart';
import 'look.dart';
import 'panel_scope.dart';
import 'panel_stack.dart';
import 'part.dart';
import 'selection_drag.dart';
import 'selection_tools.dart';
import 'text_frame.dart';
import 'text_style.dart';

/// What the text of an [EditableField] is drawn with, from the look file of its component.
typedef EditableLook = ({
  LookText text,
  Color textColor,
  LookText placeholder,
  Color placeholderColor,
  Color caret,
  double caretWidth,
  Color selection,
});

/// How many rows of text a field shows at least and at most.
typedef Rows = ({int least, int most});

/// A text field on Flutter's [EditableText], with the frame of the kit around it, or with none in an Input
/// Group. It adds to that:
///
/// - the text of the application: what the user changes is told, and the next frame shows [value] again;
/// - a press, a double and a triple one, a long one and a drag, anywhere in the frame;
/// - the name and the states for a screen reader, with what a Field, a Label and an Input Group say;
/// - Enter, which submits once for each press, and on a computer only ends the composition of an input method;
/// - the focus and the keyboard, which stay when it gets another focus node or a text of another kind;
/// - a text that is read only for undo as well;
/// - the handles and the toolbar for a finger and a pen, which are the [SelectionTools].
class EditableField extends StatefulWidget {
  const EditableField({
    super.key,
    required this.component,
    required this.frame,
    required this.look,
    required this.tools,
    required this.label,
    required this.value,
    required this.onValueChange,
    required this.placeholder,
    required this.readOnly,
    required this.invalid,
    required this.disabled,
    required this.focusNode,
    required this.pressArea,
    this.rows,
    this.keyboard = TextInputType.text,
    this.action = TextInputAction.done,
    this.isObscured = false,
    this.isCorrected = true,
    this.onSubmit,
  });

  /// The name of the component, for what development builds report.
  final String component;

  final TextFrameLook frame;
  final EditableLook look;
  final SelectionToolsLook tools;

  final String? label;
  final String value;
  final ValueChanged<String>? onValueChange;
  final String? placeholder;
  final bool readOnly;
  final bool invalid;
  final bool disabled;
  final FocusNode? focusNode;

  /// The smallest press area, in both directions. A Textarea of one row is drawn lower.
  final double pressArea;

  /// Null for a text of one line, in which Enter submits.
  final Rows? rows;

  /// The keyboard on the screen, and what its Enter says.
  final TextInputType keyboard;
  final TextInputAction action;

  /// Shows a dot for each letter, and keeps the text from the memory of the keyboard.
  final bool isObscured;

  /// Whether the system may correct what is typed, and set other dashes and quotes.
  final bool isCorrected;

  final VoidCallback? onSubmit;

  /// What the keyboard of the system is chosen by.
  (TextInputType, TextInputAction, bool, bool) get _kind =>
      (keyboard, action, isObscured, isCorrected);

  @override
  State<EditableField> createState() => _EditableFieldState();
}

class _EditableFieldState extends State<EditableField>
    implements TextSelectionGestureDetectorBuilderDelegate {
  late final _text = TextEditingController(text: _valueShown);
  final _tools = GlobalKey<SelectionToolsState>();
  final _surface = GlobalKey();
  late final _gestures = _Gestures(
    delegate: this,
    tools: () => _tools.currentState!,
  );

  FocusNode? _own;
  FocusNode get _focus => widget.focusNode ?? (_own ??= FocusNode());

  /// Whether the last node that was told to this widget had the focus. A node that the application has
  /// disposed does not say so any more.
  var _hadFocus = false;

  /// Whether the focus is on its way from one node to the next, for the frame in which none has it.
  var _isMoving = false;

  bool get _hasFocus => !_isDisabled && (_focus.hasFocus || _isMoving);

  GroupedInput? _group;
  var _isDisabled = false;

  @override
  final editableTextKey = GlobalKey<EditableTextState>();

  @override
  bool get forcePressEnabled => defaultTargetPlatform == TargetPlatform.iOS;

  @override
  bool get selectionEnabled => !_isDisabled;

  @override
  void initState() {
    super.initState();
    _focus.addListener(_changed);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final group = InputGroupScope.of(context);
    if (group != _group) _group?.leave(this);
    _group = group;
  }

  @override
  void didUpdateWidget(EditableField before) {
    super.didUpdateWidget(before);
    if (before.readOnly != widget.readOnly ||
        before.focusNode != widget.focusNode) {
      _guardHistoryAfterListeners();
    }
    if (before.focusNode != widget.focusNode) {
      (before.focusNode ?? _own)?.removeListener(_changed);
      _focus.addListener(_changed);
      if (_hadFocus) {
        _isMoving = true;
        SchedulerBinding.instance.addPostFrameCallback((_) => _moveFocus());
      }
    }
    if (before._kind != widget._kind && _hadFocus) {
      // Disconnect before _follow writes the new value: it may be a password, and the old keyboard
      // may still be learning from every change to this controller.
      _disconnect(editableTextKey.currentState!);
      _text.clearComposing();
      // The menu of an iPhone needs that connection too.
      _tools.currentState!.hideToolbar();
      SchedulerBinding.instance.addPostFrameCallback((_) => _askAnew());
    }
  }

  @override
  void dispose() {
    // Deactivation alone may just move the group with this same Input. A different group is handled
    // in didChangeDependencies, and a replacement Input tells the group itself.
    _group?.leave(this);
    _focus.removeListener(_changed);
    if (UndoManager.client == _noHistory) UndoManager.client = null;
    _own?.dispose();
    _text.dispose();
    super.dispose();
  }

  void _changed() {
    setState(() => _hadFocus = _focus.hasFocus);
    if (!_hadFocus) _tools.currentState?.leave();
    _guardHistoryAfterListeners();
  }

  /// What would change the text although it is read only, because Flutter does not ask that first.
  static final _changes = <Type, Action<Intent>>{
    UndoTextIntent: DoNothingAction(),
    RedoTextIntent: DoNothingAction(),
    TransposeCharactersIntent: DoNothingAction(),
  };

  /// An iPhone asks the history of Flutter for undo and redo itself, past every action. While the text is
  /// read only, [_noHistory] stands in its place, and it waits in [_history].
  final _noHistory = _NoHistory();
  UndoManagerClient? _history;

  void _guardHistoryAfterListeners() {
    if (defaultTargetPlatform != TargetPlatform.iOS) return;
    // UndoHistory may hear of the focus after us. Wait for that, not for another frame: an undo can
    // arrive before then.
    scheduleMicrotask(() {
      if (mounted) _guardHistory();
    });
  }

  void _guardHistory() {
    final client = UndoManager.client;
    // On a change of node the history may have missed the loss of focus. Release only our own.
    final ours = switch (client) {
      final State<UndoHistory<TextEditingValue>> state =>
        state.mounted && state.widget.value == _text,
      _ => false,
    };
    final UndoManagerClient? next;
    if (!_focus.hasFocus || _isDisabled) {
      if (!ours && client != _noHistory) return;
      next = null;
    } else if (widget.readOnly) {
      if (!ours) return;
      _history = client;
      next = _noHistory;
    } else {
      if (client != _noHistory) return;
      next = _history;
    }
    UndoManager.client = next;
    UndoManager.setUndoState(
      canUndo: next?.canUndo ?? false,
      canRedo: next?.canRedo ?? false,
    );
  }

  /// The text of the application, as this field can show it.
  String get _valueShown => widget.rows == null
      ? widget.value.replaceAll(_lineEnd, ' ')
      : widget.value;

  /// Shows the text of the application, where it is not what stands here. The caret stays where it is, or
  /// goes to the end of a text that is shorter than that. Where it would stand inside a letter of several
  /// code units, it goes before that letter: the next one typed would tear it apart.
  void _follow() {
    final value = _valueShown;
    if (value == _text.text) return;
    _text.value = TextEditingValue(
      text: value,
      selection: wholeLetters(value, _text.selection),
    );
    _tools.currentState?.replaced();
  }

  void _tell(String value) {
    _tools.currentState!.hide();
    widget.onValueChange?.call(value);
    // The next frame shows whether the application follows.
    if (mounted) setState(() {});
  }

  /// Enter on the keyboard of the system.
  void _enter() {
    final onlyEndsWord = _onlyEndsWord();
    _text.clearComposing();
    if (onlyEndsWord) return;
    if (_isOnPhone) {
      // The focus stays with an Android phone. An iPhone answers that its keyboard is gone, and Flutter then
      // takes the focus away. A press on the field brings back both.
      unawaited(_hideKeyboard());
    }
    if (!widget.readOnly) widget.onSubmit?.call();
  }

  Future<void> _hideKeyboard() async {
    try {
      await SystemChannels.textInput.invokeMethod<void>('TextInput.hide');
    } catch (exception, stack) {
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: exception,
          stack: stack,
          library: 'pickman',
          context: ErrorDescription('while hiding the keyboard after Enter'),
        ),
      );
    }
  }

  /// Whether an Enter also submits while a word is in composition: on a phone and not on a computer, as the
  /// user of the kit decided on 2026-12-30. A keyboard such as Gboard keeps ordinary words in composition, so
  /// that the first "Done" behind one might do nothing otherwise.
  static bool get _submitsWhileComposing => _isOnPhone;

  /// Whether an Enter now does no more than to end the composition of a word.
  bool _onlyEndsWord() {
    final composing = _text.value.composing;
    final isComposing = composing.isValid && !composing.isCollapsed;
    return isComposing && !_submitsWhileComposing;
  }

  static bool get _isOnPhone => switch (defaultTargetPlatform) {
    TargetPlatform.android ||
    TargetPlatform.iOS ||
    TargetPlatform.fuchsia => true,
    TargetPlatform.linux ||
    TargetPlatform.macOS ||
    TargetPlatform.windows => false,
  };

  /// Gives the new focus node the focus that the old one had. Flutter hears nothing of the change: it would
  /// go on taking what is typed for a field without the focus.
  void _moveFocus() {
    if (!mounted) return;
    final editable = editableTextKey.currentState!;
    // It listens to the window from each gain of the focus to the loss, and this loss it has not heard.
    WidgetsBinding.instance.removeObserver(editable);
    if (_isDisabled || !_focus.canRequestFocus) {
      // A parent may have excluded the field from focus in the same build.
      _disconnect(editable);
      _text.clearComposing();
    } else {
      // It leaves the selection alone, where a focus from outside may select all.
      editable.requestKeyboard();
      FocusManager.instance.applyFocusChangesIfNeeded();
    }
    setState(() {
      _isMoving = false;
      _hadFocus = _focus.hasFocus;
    });
    // The old node no longer tells us, and a node that never took the focus has no loss to tell of.
    if (!_hadFocus) _tools.currentState?.leave();
  }

  /// Asks the system for its keyboard as if the field had only now got the focus, because it is one of
  /// another kind. Flutter tells the open connection of that, but an Android phone does not listen, and an
  /// iPhone takes over only whether the letters show as dots. So the old keyboard would go on suggesting and
  /// learning in a field that became a password.
  void _askAnew() {
    if (!mounted || !_hasFocus) return;
    editableTextKey.currentState!.requestKeyboard();
  }

  bool get _isFixed => widget.readOnly || _isDisabled;

  /// Ends that connection. It cannot be reached, so another one takes its place and is closed.
  void _disconnect(EditableTextState editable) {
    // Ask the editor that holds it, not the field that is about to replace its options.
    if (editable.widget.readOnly &&
        defaultTargetPlatform != TargetPlatform.macOS) {
      return;
    }
    TextInput.attach(editable, editable.textInputConfiguration).close();
  }

  /// A screen reader presses without a pointer. Outside of an open panel that only closes the panel.
  void _pressBySemantics() {
    final around = PanelScope.panelAround(context);
    if (!panelStack.closeForPress(_focus, around: around)) _takeCaret();
  }

  /// Gives the field the focus with the caret, and brings the keyboard.
  void _takeCaret() {
    if (!_isDisabled) editableTextKey.currentState?.requestKeyboard();
  }

  /// A press beside the text, on what an Input Group has there. It leaves only the caret, where a selection
  /// ended: the next letter would replace what is selected.
  void _takeCaretFromBeside() {
    if (_isDisabled) return;
    final TextEditingValue(:selection) = _text.value;
    if (!selection.isCollapsed) {
      editableTextKey.currentState?.userUpdateTextEditingValue(
        _text.value.copyWith(
          selection: TextSelection.collapsed(offset: selection.extentOffset),
        ),
        SelectionChangedCause.tap,
      );
    }
    _takeCaret();
  }

  @override
  Widget build(BuildContext context) {
    final EditableField(:frame, :disabled) = widget;
    final field = FieldScope.of(context);
    final name = field.label ?? widget.label;
    final isInvalid = widget.invalid || field.error != null;
    final hints = [?InputGroupScope.textsAround(context), ?field.hint];
    _isDisabled = disabled || field.disabled;
    _focus.canRequestFocus = !_isDisabled;
    _follow();
    // Not while the focus is still on its way out: Flutter then puts the caret at the end.
    if (_isDisabled && !_focus.hasFocus && _text.selection.isValid) {
      _text.selection = const TextSelection.collapsed(offset: -1);
    }
    reportNoName(
      [
        widget.component,
        if (widget.placeholder case final example?) '"$example"',
      ].join(' '),
      name,
      widget.focusNode,
    );

    final states = {
      if (_hasFocus) LookState.focus,
      if (isInvalid) LookState.error,
      if (_isDisabled) LookState.disabled,
    };
    final group = _group?..tell(this, states, takeCaret: _takeCaretFromBeside);
    final content = Align(
      alignment: widget.rows == null
          ? AlignmentDirectional.centerStart
          : AlignmentDirectional.topStart,
      heightFactor: 1,
      child: _content(context, name),
    );

    return Part(
      'control',
      child: TakesFieldLabel(
        child: PressArea(
          least: widget.pressArea,
          control: widget.focusNode,
          child: NamedByLabel(
            control: widget.focusNode,
            properties: SemanticsProperties(
              label: name,
              hint: hints.isEmpty ? null : hints.join(' '),
              isRequired: field.required ? true : null,
              validationResult: isInvalid
                  ? SemanticsValidationResult.invalid
                  : SemanticsValidationResult.none,
            ),
            child: Semantics(
              enabled: !_isDisabled,
              onTap: _isDisabled ? null : _pressBySemantics,
              onFocus: _isDisabled ? null : _takeCaret,
              child: TextFieldTapRegion(
                child: IgnorePointer(
                  ignoring: _isDisabled,
                  child: MouseRegion(
                    cursor: SystemMouseCursors.text,
                    child: Listener(
                      key: _surface,
                      behavior: HitTestBehavior.translucent,
                      onPointerDown: (event) =>
                          _tools.currentState!.goDown(event),
                      child: _gestures.buildGestureDetector(
                        behavior: HitTestBehavior.translucent,
                        child: group == null
                            ? TextFrame(
                                look: frame,
                                states: states,
                                child: content,
                              )
                            // Its press area is as high as the frame of the group.
                            : ConstrainedBox(
                                constraints: BoxConstraints(
                                  minHeight: frame.height,
                                ),
                                child: content,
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

  /// What a report calls it.
  String _called(String? name) =>
      [widget.component, name == null ? 'without a name' : '"$name"'].join(' ');

  /// The text, with the placeholder below it while there is none.
  Widget _content(BuildContext context, String? name) {
    final EditableField(:rows, :look, :placeholder) = widget;
    final editable = _editable(context, name);
    return Stack(
      children: [
        if (placeholder != null && _text.text.isEmpty)
          ExcludeSemantics(
            child: Part(
              'placeholder',
              child: Text(
                placeholder,
                style: look.placeholder.style.copyWith(
                  color: look.placeholderColor,
                ),
                maxLines: rows?.most ?? 1,
                softWrap: rows != null,
                overflow: TextOverflow.clip,
              ),
            ),
          ),
        if (rows?.most == 1)
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: look.text.lineAt(context)),
            child: editable,
          )
        else
          editable,
        // The focus belongs to the whole control, so the text itself cannot stand in a part of its own:
        // the part lies on it, where it can be seen and pressed.
        const Positioned.fill(
          child: IgnorePointer(child: Part('text', child: SizedBox.expand())),
        ),
      ],
    );
  }

  Widget _editable(BuildContext context, String? name) {
    final EditableField(:rows, :look, :isObscured, :isCorrected) = widget;
    final text = EditableText(
      key: editableTextKey,
      controller: _text,
      focusNode: _focus,
      readOnly: _isFixed,
      // Also while it is read only: the caret moves then too.
      showCursor: true,
      style: look.text.style.copyWith(color: look.textColor),
      cursorColor: Caret.hidden(look.caret),
      // Where the caret was, while a finger on the space bar of an iPhone moves it.
      backgroundCursorColor: look.placeholderColor,
      selectionColor: _hasFocus ? look.selection : null,
      // As high as its line, as on the web. Flutter leaves the space above the first line out.
      selectionHeightStyle: BoxHeightStyle.max,
      // As wide as its text, and never wider than the room.
      forceLine: rows != null,
      minLines: rows?.least,
      // One of several lines that shows only one is held low by a box around it.
      maxLines: switch (rows) {
        null => 1,
        (least: _, most: 1) => null,
        (least: _, :final most) => most,
      },
      keyboardType: widget.keyboard,
      textInputAction: widget.action,
      keyboardAppearance: PmTheme.of(context).mode,
      obscureText: isObscured,
      autocorrect: isCorrected,
      // Not together with the correction: without suggestions, an Android phone shows the keyboard of a
      // password in place of the one for an address.
      enableSuggestions: !isObscured,
      smartDashesType: isCorrected ? null : SmartDashesType.disabled,
      smartQuotesType: isCorrected ? null : SmartQuotesType.disabled,
      enableIMEPersonalizedLearning: !isObscured,
      onChanged: _tell,
      onEditingComplete: _enter,
      // The detector around the frame hears the pointer, and the frame shows the mouse.
      rendererIgnoresPointer: true,
      mouseCursor: MouseCursor.defer,
    );
    // Flutter takes the line ends out of a text of one line before it asks any other formatter, and two
    // words would grow together. This one has to come before that.
    if (rows == null) text.inputFormatters!.insert(0, _oneLine);
    final editable = Caret(
      editable: editableTextKey,
      width: look.caretWidth,
      color: look.caret,
      child: text,
    );
    return Actions(
      actions: widget.readOnly ? _changes : const {},
      child: SelectionTools(
        key: _tools,
        name: _called(name),
        look: widget.tools,
        editable: editableTextKey,
        surface: _surface,
        text: _text,
        hasFocus: _hasFocus,
        readOnly: widget.readOnly,
        isObscured: isObscured,
        // The caret blinks without drawing the page again.
        child: RepaintBoundary(
          child: rows == null
              ? EnterRepeats(
                  focusNode: _focus,
                  belongsToWord: _onlyEndsWord,
                  child: editable,
                )
              : editable,
        ),
      ),
    );
  }
}

/// The gestures of Flutter, and two of them alike on every system: a tap puts the caret at the finger, and a
/// long press selects the word there. An iPhone goes to the edge of a word with the tap. And in a text that
/// has the focus, it moves the caret with the long press, as a Mac does.
///
/// A gesture of a finger or a pen that selects something brings the handles and the toolbar, and so does a tap
/// on the caret, which takes them away again too.
class _Gestures extends TextSelectionGestureDetectorBuilder {
  _Gestures({required super.delegate, required this.tools});

  final SelectionToolsState Function() tools;

  /// Whether the last pointer that went down was a finger or a pen.
  var _isFinger = false;

  /// What was selected before it went down, or null without the focus, and whether the toolbar was there.
  TextSelection? _before;
  var _hadToolbar = false;

  void _showForFinger() {
    if (_isFinger && delegate.selectionEnabled) tools().show();
  }

  void _toggle() => _hadToolbar ? tools().hideToolbar() : tools().show();

  /// Flutter takes the dots of a password one by one, also where two of them stand for one letter.
  void _keepLettersWhole() {
    final value = editableText.textEditingValue;
    final whole = wholeLetters(value.text, value.selection);
    if (whole == value.selection) return;
    editableText.userUpdateTextEditingValue(
      value.copyWith(selection: whole),
      SelectionChangedCause.tap,
    );
  }

  /// The offset at which a line ends, when [at] is on its line break and on no other letter. For Flutter the break is
  /// a word there.
  int? _lineEndAt(TextPosition at) {
    final text = editableText.textEditingValue.text;
    final index = switch (at.affinity) {
      TextAffinity.downstream => at.offset,
      TextAffinity.upstream => at.offset - 1,
    };
    if (index < 0 || index >= text.length) return null;
    final letter = CharacterRange.at(text, index, index + 1);
    return _lineEnd.matchAsPrefix(letter.current) == null
        ? null
        : letter.stringBeforeLength;
  }

  int? _lineEndBelow(Offset point) =>
      _lineEndAt(renderEditable.getPositionForPoint(point));

  /// The offset of the line at [point] when that is empty, also behind the last line break.
  int? _emptyLineBelow(Offset point) {
    final TextEditingValue(:text) = editableText.textEditingValue;
    final at = renderEditable.getPositionForPoint(point);
    final end = at.offset == text.length ? at.offset : _lineEndAt(at);
    final isEmpty = end == 0 || end != null && _lineEnd.hasMatch(text[end - 1]);
    return isEmpty ? end : null;
  }

  /// Selects from [base] to [extent], and nothing without the second.
  void _select(int base, [int? extent]) =>
      editableText.userUpdateTextEditingValue(
        editableText.textEditingValue.copyWith(
          selection: TextSelection(
            baseOffset: base,
            extentOffset: extent ?? base,
          ),
        ),
        SelectionChangedCause.longPress,
      );

  @override
  void onTapDown(TapDragDownDetails details) {
    _end = null;
    _isFinger = !isMouse(details.kind);
    // On a computer the caret goes to the finger with this already.
    _before = renderEditable.hasFocus
        ? editableText.textEditingValue.selection
        : null;
    _hadToolbar = tools().hasToolbar;
    super.onTapDown(details);
    _keepLettersWhole();
  }

  @override
  void onSingleTapUp(TapDragUpDetails details) {
    if (tools().wasThirdTap) {
      return onTripleTapDown(
        TapDragDownDetails(
          globalPosition: details.globalPosition,
          localPosition: details.localPosition,
          kind: details.kind,
          consecutiveTapCount: 3,
        ),
      );
    }
    final before = _before;
    super.onSingleTapUp(
      TapDragUpDetails(
        globalPosition: details.globalPosition,
        localPosition: details.localPosition,
        // Flutter asks for it only on an iPhone, where a mouse is as exact as the finger should be.
        kind: PointerDeviceKind.mouse,
        consecutiveTapCount: details.consecutiveTapCount,
      ),
    );
    _keepLettersWhole();
    if (!_isFinger || !delegate.selectionEnabled) return;
    final now = editableText.textEditingValue.selection;
    if (!now.isCollapsed) {
      _showForFinger();
    } else if (before != null && before.isCollapsed && _isSame(before, now)) {
      _toggle();
    } else {
      tools().hide();
    }
  }

  /// Whether the caret stands at the same place, which at the end of a line may be one of two.
  bool _isSame(TextSelection before, TextSelection now) =>
      before.extentOffset == now.extentOffset &&
      renderEditable.getLocalRectForCaret(before.extent).top ==
          renderEditable.getLocalRectForCaret(now.extent).top;

  @override
  void onDoubleTapDown(TapDragDownDetails details) {
    super.onDoubleTapDown(details);
    if (_isFinger && delegate.selectionEnabled) {
      _end = _lineEndBelow(details.globalPosition);
      if (_end case final end?) _select(end);
      tools().show(doubleTap: details.globalPosition);
    }
  }

  @override
  void onTripleTapDown(TapDragDownDetails details) {
    super.onTripleTapDown(details);
    if (_isFinger && delegate.selectionEnabled) {
      _end = _emptyLineBelow(details.globalPosition);
      if (_end case final end?) _select(end);
    }
    _showForFinger();
  }

  @override
  void onForcePressStart(ForcePressDetails details) {
    super.onForcePressStart(details);
    if (delegate.selectionEnabled) tools().show();
  }

  @override
  void onDragSelectionStart(TapDragStartDetails details) {
    _isFinger = !isMouse(details.kind);
    super.onDragSelectionStart(details);
    _keepLettersWhole();
  }

  @override
  void onDragSelectionUpdate(TapDragUpdateDetails details) {
    if (_end case final end?) return _selectFrom(end, details.globalPosition);
    super.onDragSelectionUpdate(details);
    _keepLettersWhole();
  }

  @override
  void onDragSelectionEnd(TapDragEndDetails details) {
    super.onDragSelectionEnd(details);
    if (editableText.textEditingValue.selection.isCollapsed) return;
    _showForFinger();
  }

  /// Where the first word of a long press begins. Keep it even in a read-only text: if it becomes
  /// editable under the finger, Flutter would move a floating cursor that it never started.
  TextPosition? _word;

  /// Where a line ends, when a long press, a second or a third tap began there and so on no word.
  int? _end;

  bool get _keepWord => switch (defaultTargetPlatform) {
    TargetPlatform.iOS || TargetPlatform.macOS => renderEditable.hasFocus,
    TargetPlatform.android ||
    TargetPlatform.fuchsia ||
    TargetPlatform.linux ||
    TargetPlatform.windows => false,
  };

  @override
  void onSingleLongTapStart(LongPressStartDetails details) {
    if (!delegate.selectionEnabled) return;
    if (_keepWord) {
      renderEditable.selectWord(cause: SelectionChangedCause.longPress);
      _word = TextPosition(
        offset: editableText.textEditingValue.selection.start,
      );
      Feedback.forLongPress(editableText.context);
    } else {
      super.onSingleLongTapStart(details);
    }
    _end = _lineEndBelow(details.globalPosition);
    if (_end case final end?) _select(end);
    // Only a finger can press long. Where there is no word, the toolbar comes to the caret.
    tools().show();
  }

  @override
  void onSingleLongTapMoveUpdate(LongPressMoveUpdateDetails details) {
    if (_end case final end?) return _selectFrom(end, details.globalPosition);
    final word = _word;
    if (word == null) return super.onSingleLongTapMoveUpdate(details);
    if (!delegate.selectionEnabled) return;
    // The text may have scrolled below the finger.
    final start = renderEditable.getLocalRectForCaret(word).center;
    renderEditable.selectWordsInRange(
      from: renderEditable.localToGlobal(start),
      to: details.globalPosition,
      cause: SelectionChangedCause.longPress,
    );
  }

  /// Selects from where a line ends to the far side of the word at [point], and nothing while the finger is still there.
  void _selectFrom(int end, Offset point) {
    if (!delegate.selectionEnabled) return;
    final at = renderEditable.getPositionForPoint(point);
    final word = renderEditable.getWordBoundary(at);
    final before = editableText.textEditingValue.selection;
    _select(end, _lineEndAt(at) ?? (at.offset > end ? word.end : word.start));
    // The tools go with a selection that is gone, and the finger may still want them.
    if (editableText.textEditingValue.selection != before) tools().show();
  }

  @override
  void onSingleLongTapEnd(LongPressEndDetails details) {
    _word = null;
    _end = null;
    super.onSingleLongTapEnd(details);
  }

  @override
  void onSingleLongTapCancel() {
    _word = null;
    _end = null;
    super.onSingleLongTapCancel();
  }
}

/// A history in which there is nothing to undo.
class _NoHistory with UndoManagerClient {
  @override
  bool get canUndo => false;

  @override
  bool get canRedo => false;

  @override
  void handlePlatformUndo(UndoDirection direction) {}

  @override
  void undo() {}

  @override
  void redo() {}
}

final _lineEnd = RegExp('\r\n|[\n\r\v\f\u0085\u2028\u2029]');

/// Makes a space of each line end.
final _oneLine = FilteringTextInputFormatter.deny(
  _lineEnd,
  replacementString: ' ',
);
