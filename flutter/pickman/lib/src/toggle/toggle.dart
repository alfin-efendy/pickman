import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../shared/cut_text.dart';
import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// A button that stays on or off, as in
/// `PmToggle(label: 'Bold', pressed: bold, onPressedChange: (v) => setState(() => bold = v))`.
class PmToggle extends StatelessWidget {
  const PmToggle({
    super.key,
    required this.label,
    this.labelHidden = ToggleDefaults.labelHidden,
    this.pressed = ToggleDefaults.pressed,
    this.onPressedChange,
    this.variant = ToggleDefaults.variant,
    this.size = ToggleDefaults.size,
    this.icon,
    this.disabled = ToggleDefaults.disabled,
    this.focusNode,
  });

  /// The visible text. When [labelHidden] is true, it is not drawn and gives the accessible name.
  final String label;

  /// Shows only the icon; the control is then as wide as it is high. Without an [icon],
  /// development builds report it.
  final bool labelHidden;

  final bool pressed;

  /// Is told the new value when the user changes it.
  final ValueChanged<bool>? onPressedChange;

  final PmToggleVariant variant;
  final PmToggleSize size;

  /// Before the label, in its colour.
  final Widget? icon;

  final bool disabled;

  /// The focus of the toggle. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = ToggleLook(theme.colors, theme.text, theme.iconScale);
    final height = look.controlHeight(size: size);
    final text = look.labelText(size: size);
    if (labelHidden && icon == null) {
      report('PmToggle "$label"', 'labelHidden is true and there is no icon.');
    }
    final showLabel = !labelHidden;

    return Part(
      'control',
      child: Pressable(
        least: look.pressArea(),
        disabled: disabled || field.disabled,
        focusNode: focusNode,
        onPress: () => onPressedChange?.call(!pressed),
        semantics: SemanticsProperties(
          button: true,
          selected: pressed,
          label: label,
          hint: field.hint,
          isRequired: field.required ? true : null,
          validationResult: field.validation,
        ),
        builder: (context, states) => Opacity(
          opacity: look.controlOpacity(
            states: {if (disabled && !field.disabled) LookState.disabled},
          ),
          child: PressScale(
            scale: look.controlScale(states: states),
            motion: ToggleLook.controlScaleMotion,
            child: Surface(
              radius: look.controlRadius(),
              fill: look.controlFill(
                pressed: pressed,
                states: states,
                variant: variant,
              ),
              fillMotion: ToggleLook.controlFillMotion.transition,
              line: look.controlLine(pressed: pressed, variant: variant),
              lineWidth: look.controlLineWidth(),
              ring: look.controlRing(states: states),
              ringWidth: look.controlRingWidth(),
              ringGap: look.controlRingGap(),
              child: Container(
                constraints: BoxConstraints(
                  minHeight: height,
                  minWidth: labelHidden ? height : 0,
                ),
                padding: EdgeInsets.symmetric(
                  horizontal: look.controlPaddingX(
                    labelHidden: labelHidden,
                    size: size,
                  ),
                ),
                child: Center(
                  widthFactor: 1,
                  heightFactor: 1,
                  child: ContentColor(
                    color: look.labelColor(
                      pressed: pressed,
                      variant: variant,
                      states: states,
                    ),
                    style: text.style,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (icon != null)
                          Padding(
                            padding: EdgeInsetsDirectional.only(
                              end: showLabel ? look.controlGap(size: size) : 0,
                            ),
                            child: Part(
                              'icon',
                              child: IconTheme.merge(
                                data: IconThemeData(
                                  size: look.iconSize(
                                    labelHidden: labelHidden,
                                    size: size,
                                  ),
                                ),
                                child: SizedBox.square(
                                  dimension: look.iconSize(
                                    labelHidden: labelHidden,
                                    size: size,
                                  ),
                                  child: FittedBox(child: icon),
                                ),
                              ),
                            ),
                          ),
                        if (showLabel)
                          Flexible(child: Part('label', child: CutText(label))),
                      ],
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
