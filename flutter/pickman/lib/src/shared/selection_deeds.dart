/// What the toolbar of a text field, a screen reader and the keys do with the text and the clipboard.
library;

import 'dart:async';

import 'package:flutter/widgets.dart';

import 'clipboard_watch.dart';
import 'selection_toolbar.dart';
import 'selection_turn.dart';

/// Does each [SelectionDeed], and knows which of them can act. [turns] says what a press and an answer belong to.
class SelectionDeeds {
  SelectionDeeds(this.editable, {required VoidCallback onAnswer})
    : clipboard = ClipboardWatch(onAnswer);

  final EditableTextState? Function() editable;
  final ClipboardWatch clipboard;
  final turns = SelectionTurns();

  /// What can act on [value], in the order of the buttons.
  List<SelectionDeed> on(
    TextEditingValue value, {
    required bool readOnly,
    required bool isObscured,
  }) {
    final TextEditingValue(:text, :selection) = value;
    final isAll = selection.start == 0 && selection.end == text.length;
    return [
      if (selection.isValid && !selection.isCollapsed && !isObscured) ...[
        if (!readOnly) SelectionDeed.cut,
        SelectionDeed.copy,
      ],
      if (!readOnly && clipboard.hasText) SelectionDeed.paste,
      // Nothing could be done with a password that is read only.
      if (text.isNotEmpty && !isAll && !(readOnly && isObscured))
        SelectionDeed.selectAll,
    ];
  }

  // A copy can leave the selection and its actions unchanged, but still cancels a paste that is waiting.
  var _action = 0;

  /// Does it to what is selected now.
  void act(SelectionDeed deed) {
    final action = ++_action;
    const cause = SelectionChangedCause.toolbar;
    switch (deed) {
      case SelectionDeed.cut:
        editable()!.cutSelection(cause);
        clipboard.ask();
      case SelectionDeed.copy:
        // On Android it takes the selection back too.
        editable()!.copySelection(cause);
        clipboard.ask();
      case SelectionDeed.paste:
        final turn = turns.now;
        unawaited(
          _paste(cause, isLate: () => turn != turns.now || action != _action),
        );
      case SelectionDeed.selectAll:
        editable()!.selectAll(cause);
    }
  }

  /// As `EditableTextState.pasteText`, which pastes into whatever stands there when the system answers, takes the
  /// focus back when the user has gone on, and fails when the field has gone.
  Future<void> _paste(
    SelectionChangedCause cause, {
    required bool Function() isLate,
  }) async {
    if (editable()?.widget.readOnly ?? true) return;
    final copied = await textInClipboard();
    final field = editable();
    if (copied == null || field == null || isLate()) return;
    final value = field.textEditingValue;
    final TextEditingValue(:selection) = value;
    if (!selection.isValid) return;
    field.userUpdateTextEditingValue(
      value
          .copyWith(selection: TextSelection.collapsed(offset: selection.end))
          .replaced(selection, copied),
      cause,
    );
  }

  /// What a key does with the clipboard, unless the application has an action of its own around [context]. The user
  /// goes on before the system answers, so what a key pastes goes to where the caret is then.
  Map<Type, Action<Intent>> byKeyIn(BuildContext context) => {
    PasteTextIntent: Action<PasteTextIntent>.overridable(
      defaultAction: CallbackAction<PasteTextIntent>(
        onInvoke: (intent) {
          final stay = turns.stay;
          return _paste(intent.cause, isLate: () => stay != turns.stay);
        },
      ),
      context: context,
    ),
    CopySelectionTextIntent: Action<CopySelectionTextIntent>.overridable(
      defaultAction: _CopyByKey(clipboard.ask),
      context: context,
    ),
  };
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
