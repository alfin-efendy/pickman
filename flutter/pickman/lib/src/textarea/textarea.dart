import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../input/selection_look.dart';
import '../shared/editable_field.dart';
import '../shared/text_frame.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Several lines of text, as in `PmTextarea(label: 'Notes', value: notes, onValueChange: setNotes)`. It grows
/// with its text from [minRows] to [maxRows], and then scrolls inside.
///
/// The page around it has to end at the keyboard on the screen, with a `Padding` of `MediaQuery.viewInsetsOf(context)`
/// around what scrolls. Then a field that is tapped comes into sight. The kit has no page that could do so.
///
/// It needs an `Overlay` above it for the handles and the toolbar that a finger gets for what it selects. A Navigator
/// brings one, and so does `Overlay.wrap`. Without one the field works, but has neither of the two.
class PmTextarea extends StatelessWidget {
  const PmTextarea({
    super.key,
    this.label,
    this.value = TextareaDefaults.value,
    this.onValueChange,
    this.placeholder,
    this.mono = TextareaDefaults.mono,
    this.minRows = TextareaDefaults.minRows,
    this.maxRows = TextareaDefaults.maxRows,
    this.readOnly = TextareaDefaults.readOnly,
    this.invalid = TextareaDefaults.invalid,
    this.disabled = TextareaDefaults.disabled,
    this.focusNode,
  });

  /// The accessible name. It may be left out where a Field or a Label gives one.
  final String? label;

  final String value;

  /// Is told the new text when the user changes it.
  final ValueChanged<String>? onValueChange;

  /// An example, shown while the text is empty. It is never the only label.
  final String? placeholder;

  /// Whether the text is one that a machine reads, such as a script.
  final bool mono;

  /// How many rows it shows at least, a whole number from 1.
  final num minRows;

  /// How many rows it shows at most. Where it is less than [minRows], that one counts.
  final num maxRows;

  /// The text can be selected and copied, and not changed.
  final bool readOnly;

  final bool invalid;
  final bool disabled;

  /// The focus of the field. Without one, it makes its own.
  final FocusNode? focusNode;

  Rows get _rows {
    final least = math.max(1, minRows.round());
    final most = math.max(least, maxRows.round());
    if (least != minRows || most != maxRows) {
      report(
        'PmTextarea, minRows $minRows and maxRows $maxRows',
        'they are whole numbers from 1, and maxRows is not less than minRows. '
            'It shows $least to $most rows.',
      );
    }
    return (least: least, most: most);
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = TextareaLook(theme.colors, theme.text, theme.iconScale);
    return EditableField(
      component: 'PmTextarea',
      frame: TextFrameLook(
        padding: EdgeInsets.symmetric(
          horizontal: look.controlPaddingX(),
          vertical: look.controlPaddingY(),
        ),
        ownWidth: TextareaLook.ownWidth,
        radius: look.controlRadius(),
        fill: look.controlFill(),
        line: look.controlLine,
        lineWidth: look.controlLineWidth,
        lineMotion: TextareaLook.controlLineMotion,
        ring: look.controlRing,
        ringWidth: look.controlRingWidth(),
        ringGap: look.controlRingGap(),
        ringMotion: TextareaLook.controlRingMotion,
        opacity: look.controlOpacity,
        xMotion: TextareaLook.controlXMotion,
      ),
      look: (
        text: look.textText(mono: mono),
        textColor: look.textColor(),
        placeholder: look.placeholderText(mono: mono),
        placeholderColor: look.placeholderColor(),
        caret: look.caretColor(),
        caretWidth: look.caretWidth(),
        selection: look.selectionFill(),
      ),
      tools: selectionToolsLook(theme),
      label: label,
      value: value,
      onValueChange: onValueChange,
      placeholder: placeholder,
      readOnly: readOnly,
      invalid: invalid,
      disabled: disabled,
      focusNode: focusNode,
      pressArea: look.pressArea(),
      rows: _rows,
      keyboard: TextInputType.multiline,
      action: TextInputAction.newline,
      isCorrected: !mono,
    );
  }
}
