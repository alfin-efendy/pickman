import 'dart:math' as math;

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../shared/cut_text.dart';
import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../spinner/spinner.dart';
import '../theme/moving.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Starts an action, as in `PmButton(label: 'Add command', onPress: add)`.
///
/// Two Buttons that take turns at one place each need a `key`: without it Flutter keeps the one Button and gives it
/// another text, and a finger that still holds the first one presses the second.
class PmButton extends StatefulWidget {
  const PmButton({
    super.key,
    required this.label,
    this.accessibleName,
    this.variant = ButtonDefaults.variant,
    this.size = ButtonDefaults.size,
    this.icon,
    this.iconEnd,
    this.loading = ButtonDefaults.loading,
    this.disabled = ButtonDefaults.disabled,
    this.onPress,
    this.focusNode,
  });

  /// The visible text. In the icon sizes it is not drawn and gives the accessible name.
  final String label;

  /// Announced instead of [label]. It contains the label.
  final String? accessibleName;

  final PmButtonVariant variant;
  final PmButtonSize size;

  /// Before the label, in its colour. Required in the icon sizes.
  final Widget? icon;

  /// After the label, in its colour.
  final Widget? iconEnd;

  /// While it loads, the button keeps the focus and does nothing.
  final bool loading;

  final bool disabled;

  /// A tap, a click, Enter or Space, unless the button is disabled or loading.
  final VoidCallback? onPress;

  /// The focus of the button. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  State<PmButton> createState() => _PmButtonState();
}

class _PmButtonState extends State<PmButton>
    with SingleTickerProviderStateMixin {
  static final _width = ButtonLook.spinnerWidthMotion;
  static final _scale = ButtonLook.spinnerScaleMotion;

  double get _end => widget.loading ? _width.to! : _width.from!;

  /// How much of the Spinner is there, from none to all of it.
  late final _spinner = MovingValue(this, _end, MovingKind.place);

  @override
  void dispose() {
    _spinner.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final PmButton(:label, :variant, :size, :loading, :disabled) = widget;
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = ButtonLook(theme.colors, theme.text, theme.iconScale);
    final height = look.controlHeight(size: size);
    // The icon sizes have no text style, because they draw no label.
    final text = look.labelText(size: size);
    if (text == null && widget.icon == null) {
      report(
        'PmButton "$label"',
        'the size ${size.name} shows only an icon, and there is none.',
      );
    }
    _spinner
      ..reduced = theme.reduced
      ..to(_end, _width.transition!);

    return Part(
      'control',
      child: Pressable(
        least: look.pressArea(),
        pressName: label,
        disabled: disabled || field.disabled,
        focusNode: widget.focusNode,
        onPress: loading ? null : () => widget.onPress?.call(),
        semantics: SemanticsProperties(
          button: true,
          label: widget.accessibleName ?? label,
          value: loading ? theme.words.loading : null,
          hint: field.hint,
          isRequired: field.required ? true : null,
          validationResult: field.validation,
        ),
        builder: (context, states) => Opacity(
          opacity: look.controlOpacity(
            // A Field dims all that stands in it.
            states: {if (disabled && !field.disabled) LookState.disabled},
          ),
          child: PressScale(
            scale: look.controlScale(states: states),
            motion: ButtonLook.controlScaleMotion,
            child: Surface(
              radius: look.controlRadius(),
              fill: look.controlFill(variant: variant, states: states),
              fillMotion: ButtonLook.controlFillMotion.transition,
              line: look.controlLine(variant: variant),
              lineWidth: look.controlLineWidth(),
              ring: look.controlRing(states: states),
              ringWidth: look.controlRingWidth(),
              ringGap: look.controlRingGap(),
              child: Container(
                constraints: BoxConstraints(
                  minHeight: height,
                  minWidth: text == null ? height : 0,
                ),
                padding: EdgeInsets.symmetric(
                  horizontal: look.controlPaddingX(size: size),
                ),
                child: Center(
                  widthFactor: 1,
                  heightFactor: 1,
                  child: ContentColor(
                    color: look.labelColor(variant: variant, states: states),
                    style: (text?.style ?? const TextStyle()).copyWith(
                      decoration:
                          look.labelUnderline(variant: variant, states: states)
                          ? TextDecoration.underline
                          : TextDecoration.none,
                    ),
                    child: ListenableBuilder(
                      listenable: _spinner,
                      builder: (context, _) => _content(theme, look),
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

  /// The Spinner, the icon, the label and the icon behind it.
  Widget _content(PmThemeData theme, ButtonLook look) {
    final PmButton(:label, :size, :icon, :iconEnd) = widget;
    final gap = look.controlGap(size: size);
    // On its way back the spring goes a little further than its end.
    final share = math.max(0.0, _spinner.value);
    final hasLabel = look.labelText(size: size) != null;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (share > 0)
          _Slot(
            share: share,
            gap: gap,
            child: Part(
              'spinner',
              child: Transform.scale(
                scale: _scale.from! + (_scale.to! - _scale.from!) * share,
                child: spinnerRing(theme, look.spinnerSize(size: size)),
              ),
            ),
          ),
        // Without a label, the Spinner takes the place of the icon and pushes it out.
        if (icon != null && (hasLabel || share < 1))
          _Slot(
            share: hasLabel ? 1 : 1 - share,
            gap: gap,
            child: _Icon(icon, size: look.iconSize(size: size)),
          ),
        if (hasLabel) ...[
          Flexible(child: Part('label', child: CutText(label))),
          if (iconEnd != null)
            Padding(
              padding: EdgeInsetsDirectional.only(start: gap),
              child: _Icon(iconEnd, size: look.iconSize(size: size)),
            ),
        ],
      ],
    );
  }
}

/// The room of [child] and the [gap] behind it. Of each, [share] is there, and the rest of the child is
/// cut off.
class _Slot extends StatelessWidget {
  const _Slot({required this.share, required this.gap, required this.child});

  final double share;
  final double gap;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsetsDirectional.only(end: gap * share),
    child: ClipRect(
      clipBehavior: share < 1 ? Clip.hardEdge : Clip.none,
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        widthFactor: share,
        heightFactor: 1,
        child: child,
      ),
    ),
  );
}

/// An icon of the kit or of the application, as large as the contract says.
class _Icon extends StatelessWidget {
  const _Icon(this.icon, {required this.size});

  final Widget icon;
  final double size;

  @override
  Widget build(BuildContext context) => Part(
    'icon',
    child: IconTheme.merge(
      data: IconThemeData(size: size),
      child: SizedBox.square(
        dimension: size,
        child: FittedBox(child: icon),
      ),
    ),
  );
}
