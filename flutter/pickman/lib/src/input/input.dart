import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../shared/editable_field.dart';
import '../shared/text_frame.dart';
import '../theme/theme.dart';
import 'look.g.dart';
import 'selection_look.dart';

/// One line of text, as in `PmInput(label: 'Name', value: name, onValueChange: setName)`.
///
/// The page around it has to end at the keyboard on the screen, with a `Padding` of `MediaQuery.viewInsetsOf(context)`
/// around what scrolls. Then a field that is tapped comes into sight. The kit has no page that could do so.
///
/// It needs an `Overlay` above it for the handles and the toolbar that a finger gets for what it selects. A Navigator
/// brings one, and so does `Overlay.wrap`. Without one the field works, but has neither of the two.
class PmInput extends StatelessWidget {
  const PmInput({
    super.key,
    this.label,
    this.value = InputDefaults.value,
    this.onValueChange,
    this.placeholder,
    this.kind = InputDefaults.kind,
    this.mono = InputDefaults.mono,
    this.readOnly = InputDefaults.readOnly,
    this.invalid = InputDefaults.invalid,
    this.disabled = InputDefaults.disabled,
    this.onSubmit,
    this.focusNode,
  });

  /// The accessible name. It may be left out where a Field or a Label gives one.
  final String? label;

  final String value;

  /// Is told the new text when the user changes it.
  final ValueChanged<String>? onValueChange;

  /// An example, shown while the text is empty. It is never the only label.
  final String? placeholder;

  /// Chooses the keyboard on the screen. With [PmInputKind.decimal] the value stays the text that was typed.
  final PmInputKind kind;

  /// Whether the text is one that a machine reads, such as a command.
  final bool mono;

  /// The text can be selected and copied, and not changed.
  final bool readOnly;

  final bool invalid;
  final bool disabled;

  /// Is called on Enter, unless it is [readOnly].
  final VoidCallback? onSubmit;

  /// The focus of the field. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = InputLook(theme.colors, theme.text, theme.iconScale);
    return EditableField(
      component: 'PmInput',
      frame: TextFrameLook(
        height: look.controlHeight(),
        padding: EdgeInsets.symmetric(horizontal: look.controlPaddingX()),
        ownWidth: InputLook.ownWidth,
        radius: look.controlRadius(),
        fill: look.controlFill(),
        line: look.controlLine,
        lineWidth: look.controlLineWidth,
        lineMotion: InputLook.controlLineMotion,
        ring: look.controlRing,
        ringWidth: look.controlRingWidth(),
        ringGap: look.controlRingGap(),
        ringMotion: InputLook.controlRingMotion,
        opacity: look.controlOpacity,
        xMotion: InputLook.controlXMotion,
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
      keyboard: switch (kind) {
        PmInputKind.text ||
        PmInputKind.password ||
        PmInputKind.search => TextInputType.text,
        PmInputKind.email => TextInputType.emailAddress,
        PmInputKind.url => TextInputType.url,
        PmInputKind.tel => TextInputType.phone,
        PmInputKind.decimal => const TextInputType.numberWithOptions(
          decimal: true,
        ),
      },
      action: kind == PmInputKind.search
          ? TextInputAction.search
          : TextInputAction.done,
      isObscured: kind == PmInputKind.password,
      // An address, a number and a command are right as they were typed.
      isCorrected:
          !mono && (kind == PmInputKind.text || kind == PmInputKind.search),
      onSubmit: onSubmit,
    );
  }
}
