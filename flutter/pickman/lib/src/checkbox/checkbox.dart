import 'dart:math' as math;

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// One choice that is on, off or mixed, as in
/// `PmCheckbox(label: 'Send me updates', checked: send, onCheckedChange: (v) => setState(() => send = v))`.
class PmCheckbox extends StatefulWidget {
  const PmCheckbox({
    super.key,
    required this.label,
    this.labelHidden = CheckboxDefaults.labelHidden,
    this.description,
    this.checked = CheckboxDefaults.checked,
    this.onCheckedChange,
    this.mixed = CheckboxDefaults.mixed,
    this.onMixedChange,
    this.invalid = CheckboxDefaults.invalid,
    this.disabled = CheckboxDefaults.disabled,
    this.focusNode,
  });

  /// The visible text beside the square. When [labelHidden] is true, it is announced only.
  final String label;

  /// The label is announced only, not drawn.
  final bool labelHidden;

  /// Under the label.
  final String? description;

  final bool checked;

  /// Is told the new value when the user changes it.
  final ValueChanged<bool>? onCheckedChange;

  /// Shows a line instead of the check. A press ends it and sets [checked] to yes:
  /// [onMixedChange] fires with no, then [onCheckedChange] with yes, unless [checked] was yes already.
  final bool mixed;

  /// Is told when mixed ends.
  final ValueChanged<bool>? onMixedChange;

  final bool invalid;

  final bool disabled;

  /// The focus of the checkbox. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  State<PmCheckbox> createState() => _PmCheckboxState();
}

class _PmCheckboxState extends State<PmCheckbox> with TickerProviderStateMixin {
  /// Whether the mark is visible (checked or mixed).
  bool get _showMark => widget.checked || widget.mixed;

  // Mark enter/leave animations.
  late final _markOpacity = MovingValue(
    this,
    _showMark ? 1 : 0,
    MovingKind.look,
  );
  late final _markScale = MovingValue(
    this,
    _showMark ? 1 : 0,
    MovingKind.place,
  );

  /// How much of the check path is drawn (0..1). The mixed line does not animate length.
  late final _markLength = MovingValue(
    this,
    _showMark ? 1 : 0,
    MovingKind.place,
  );

  bool _wasShowing = false;

  /// Tracks whether we have ever shown a mark, to avoid animating on first build.
  bool _first = true;

  /// Whether the delayed length animation is pending.
  bool _lengthDelayPending = false;

  @override
  void dispose() {
    _markOpacity.dispose();
    _markScale.dispose();
    _markLength.dispose();
    super.dispose();
  }

  void _press() {
    if (widget.mixed) {
      // A press on a mixed box ends mixed and checks.
      widget.onMixedChange?.call(false);
      if (!widget.checked) {
        widget.onCheckedChange?.call(true);
      }
    } else {
      widget.onCheckedChange?.call(!widget.checked);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = CheckboxLook(theme.colors, theme.text, theme.iconScale);
    final choices = {
      if (widget.checked) LookChoice.checked,
      if (widget.mixed) LookChoice.mixed,
    };
    final isInvalid = widget.invalid || field.error != null;

    _markOpacity.reduced = theme.reduced;
    _markScale.reduced = theme.reduced;
    _markLength.reduced = theme.reduced;

    final showMark = _showMark;

    if (!_first) {
      if (showMark && !_wasShowing) {
        // Mark enters.
        _markOpacity
          ..jump(CheckboxLook.markOpacityWhenItEntersMotion.from!)
          ..to(
            CheckboxLook.markOpacityWhenItEntersMotion.to!,
            CheckboxLook.markOpacityWhenItEntersMotion.transition!,
          );
        _markScale
          ..jump(CheckboxLook.markScaleWhenItEntersMotion.from!)
          ..to(
            CheckboxLook.markScaleWhenItEntersMotion.to!,
            CheckboxLook.markScaleWhenItEntersMotion.transition!,
          );
        // The mark length starts after a delay of 40 ms.
        _markLength.jump(CheckboxLook.markLengthMotion.from!);
        if (!_lengthDelayPending) {
          _lengthDelayPending = true;
          Future<void>.delayed(CheckboxLook.markLengthMotion.delay, () {
            if (!mounted) return;
            _lengthDelayPending = false;
            _markLength.to(
              CheckboxLook.markLengthMotion.to!,
              CheckboxLook.markLengthMotion.transition!,
            );
          });
        }
      } else if (!showMark && _wasShowing) {
        // Mark leaves.
        _markOpacity
          ..jump(CheckboxLook.markOpacityWhenItLeavesMotion.from!)
          ..to(
            CheckboxLook.markOpacityWhenItLeavesMotion.to!,
            CheckboxLook.markOpacityWhenItLeavesMotion.transition!,
          );
        _markScale
          ..jump(CheckboxLook.markScaleWhenItLeavesMotion.from!)
          ..to(
            CheckboxLook.markScaleWhenItLeavesMotion.to!,
            CheckboxLook.markScaleWhenItLeavesMotion.transition!,
          );
        _markLength.jump(0);
      } else if (showMark) {
        // Already showing, e.g. checked -> mixed.
        _markOpacity.jump(1);
        _markScale.jump(1);
        _markLength.jump(1);
      }
    } else {
      // First build: jump to position.
      _markOpacity.jump(showMark ? 1 : 0);
      _markScale.jump(showMark ? 1 : 0);
      _markLength.jump(showMark ? 1 : 0);
      _first = false;
    }
    _wasShowing = showMark;

    final labelStyle = look.labelText();
    final showLabel = !widget.labelHidden;

    return Part(
      'square',
      child: Pressable(
        least: look.pressArea(),
        disabled: widget.disabled || field.disabled,
        focusNode: widget.focusNode,
        keys: const [LogicalKeyboardKey.space],
        onPress: _press,
        semantics: SemanticsProperties(
          checked: widget.checked,
          mixed: widget.mixed ? true : null,
          label: widget.label,
          hint: field.hint,
          isRequired: field.required ? true : null,
          validationResult: widget.invalid || field.error != null
              ? SemanticsValidationResult.invalid
              : field.validation,
        ),
        builder: (context, states) {
          final squareWidget = Opacity(
            opacity: look.squareOpacity(
              states: {
                if (widget.disabled && !field.disabled) LookState.disabled,
              },
            ),
            child: PressScale(
              scale: look.squareScale(states: states),
              motion: CheckboxLook.squareScaleMotion,
              child: Surface(
                radius: look.squareRadius(),
                fill: look.squareFill(choices: choices),
                line: look.squareLine(
                  states: {if (isInvalid) LookState.error},
                  choices: choices,
                ),
                lineWidth: look.squareLineWidth(),
                ring: look.squareRing(states: states),
                ringWidth: look.squareRingWidth(),
                ringGap: look.squareRingGap(),
                child: SizedBox(
                  width: look.squareWidth(),
                  height: look.squareHeight(),
                  child: AnimatedBuilder(
                    animation: Listenable.merge([
                      _markOpacity,
                      _markScale,
                      _markLength,
                    ]),
                    builder: (context, _) {
                      if (_markOpacity.value <= 0 && _markScale.value <= 0) {
                        return const SizedBox.shrink();
                      }
                      return Part(
                        'mark',
                        child: CustomPaint(
                          painter: _MarkPainter(
                            color: look.markColor(choices: choices),
                            size: look.markSize(),
                            isMixed: widget.mixed,
                            opacity: _markOpacity.value.clamp(0.0, 1.0),
                            scale: _markScale.value.clamp(0.0, 1.0),
                            length: _markLength.value.clamp(0.0, 1.0),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          );

          if (!showLabel && widget.description == null) {
            return ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 32),
              child: squareWidget,
            );
          }

          // Row: square + label/description column, aligned to first line of label.
          return ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 32),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                // Centre the square on the first line of the label.
                Padding(
                  padding: EdgeInsets.only(
                    top: (labelStyle.line - look.squareHeight()) / 2,
                  ),
                  child: squareWidget,
                ),
                SizedBox(width: look.labelGap()),
                Flexible(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (showLabel)
                        Part(
                          'label',
                          child: Text(
                            widget.label,
                            style: labelStyle.style.copyWith(
                              color: look.labelColor(),
                            ),
                          ),
                        ),
                      if (widget.description != null) ...[
                        SizedBox(height: look.descriptionGap()),
                        Part(
                          'description',
                          child: Text(
                            widget.description!,
                            style: look.descriptionText().style.copyWith(
                              color: look.descriptionColor(),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Draws the check mark or the mixed line inside the square.
class _MarkPainter extends CustomPainter {
  _MarkPainter({
    required this.color,
    required this.size,
    required this.isMixed,
    required this.opacity,
    required this.scale,
    required this.length,
  });

  final Color? color;
  final double size;
  final bool isMixed;
  final double opacity;
  final double scale;
  final double length;

  @override
  void paint(Canvas canvas, Size canvasSize) {
    if (color == null || opacity <= 0 || scale <= 0) return;
    final paint = Paint()
      ..color = color!.withValues(alpha: color!.a * opacity)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.75
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final cx = canvasSize.width / 2;
    final cy = canvasSize.height / 2;
    final half = size / 2;

    canvas.save();
    canvas.translate(cx, cy);
    canvas.scale(scale);

    if (isMixed) {
      // A line 8 long, horizontal, centred.
      const lineHalf = 4.0;
      final path = Path()
        ..moveTo(-lineHalf, 0)
        ..lineTo(lineHalf * length * 2 - lineHalf, 0);
      canvas.drawPath(path, paint);
    } else {
      // Check mark: three points that form a check.
      // Sized to fit within the mark size.
      final left = Offset(-half * 0.6, 0);
      final bottom = Offset(-half * 0.1, half * 0.45);
      final right = Offset(half * 0.6, -half * 0.45);

      final totalLength = _distance(left, bottom) + _distance(bottom, right);
      final drawn = totalLength * length;

      final path = Path()..moveTo(left.dx, left.dy);
      final firstLength = _distance(left, bottom);
      if (drawn <= firstLength) {
        final t = drawn / firstLength;
        path.lineTo(
          left.dx + (bottom.dx - left.dx) * t,
          left.dy + (bottom.dy - left.dy) * t,
        );
      } else {
        path.lineTo(bottom.dx, bottom.dy);
        final remaining = drawn - firstLength;
        final secondLength = _distance(bottom, right);
        final t = math.min(remaining / secondLength, 1.0);
        path.lineTo(
          bottom.dx + (right.dx - bottom.dx) * t,
          bottom.dy + (right.dy - bottom.dy) * t,
        );
      }
      canvas.drawPath(path, paint);
    }
    canvas.restore();
  }

  static double _distance(Offset a, Offset b) =>
      math.sqrt(math.pow(a.dx - b.dx, 2) + math.pow(a.dy - b.dy, 2));

  @override
  bool shouldRepaint(_MarkPainter before) =>
      color != before.color ||
      size != before.size ||
      isMixed != before.isMixed ||
      opacity != before.opacity ||
      scale != before.scale ||
      length != before.length;
}
