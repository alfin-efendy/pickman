import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/curve.dart';
import '../behavior/spring.dart';
import '../shared/choice_row.dart';
import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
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

class _PmCheckboxState extends State<PmCheckbox> {
  void _press() {
    final PmCheckbox(:checked, :mixed) = widget;
    if (!mixed) return widget.onCheckedChange?.call(!checked);
    widget.onMixedChange?.call(false);
    if (!checked) widget.onCheckedChange?.call(true);
  }

  @override
  Widget build(BuildContext context) {
    final PmCheckbox(
      :label,
      :labelHidden,
      :description,
      :checked,
      :mixed,
      :disabled,
    ) = widget;
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = CheckboxLook(theme.colors, theme.text, theme.iconScale);
    final isInvalid = widget.invalid || field.error != null;
    final choices = {
      if (checked) LookChoice.checked,
      if (mixed) LookChoice.mixed,
    };

    // Where a parent stretches the row, it and its press area keep their width.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: Pressable(
        least: look.pressArea(),
        disabled: disabled || field.disabled,
        focusNode: widget.focusNode,
        keys: const [LogicalKeyboardKey.space],
        changesByLabel: true,
        onPress: _press,
        semantics: SemanticsProperties(
          checked: checked,
          mixed: mixed ? true : null,
          label: label,
          hint: [?description, ?field.hint].join(' '),
          isRequired: field.required ? true : null,
          validationResult: isInvalid
              ? SemanticsValidationResult.invalid
              : SemanticsValidationResult.none,
        ),
        builder: (context, states) => Part(
          'row',
          child: Opacity(
            opacity: look.rowOpacity(
              // A Field dims all that stands in it.
              states: {if (disabled && !field.disabled) LookState.disabled},
            ),
            child: ChoiceRow(
              height: look.rowHeight(),
              gap: look.rowGap(),
              textsGap: look.textsGap(),
              markHeight: look.squareHeight(),
              mark: Part(
                'square',
                child: PressScale(
                  scale: look.squareScale(states: states),
                  motion: CheckboxLook.squareScaleMotion,
                  child: Surface(
                    radius: look.squareRadius(),
                    fill: look.squareFill(choices: choices),
                    fillMotion: CheckboxLook.squareFillMotion.transition,
                    line: look.squareLine(
                      states: {if (isInvalid) LookState.error},
                      choices: choices,
                    ),
                    lineMotion: CheckboxLook.squareLineMotion.transition,
                    lineWidth: look.squareLineWidth(),
                    ring: look.squareRing(states: states),
                    ringWidth: look.squareRingWidth(),
                    ringGap: look.squareRingGap(),
                    child: SizedBox(
                      width: look.squareWidth(),
                      height: look.squareHeight(),
                      child: Center(
                        child: Part(
                          'mark',
                          child: _Mark(
                            look: look,
                            isThere: checked || mixed,
                            isMixed: mixed,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              label: labelHidden
                  ? null
                  : (
                      text: label,
                      style: look.labelText(),
                      color: look.labelColor(),
                    ),
              description: description == null
                  ? null
                  : (
                      text: description,
                      style: look.descriptionText(),
                      color: look.descriptionColor(),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The check, or the line of a mixed box. It enters and leaves as the contract says, and is there at once
/// when the page opens.
class _Mark extends StatefulWidget {
  const _Mark({
    required this.look,
    required this.isThere,
    required this.isMixed,
  });

  final CheckboxLook look;
  final bool isThere;
  final bool isMixed;

  @override
  State<_Mark> createState() => _MarkState();
}

class _MarkState extends State<_Mark> with TickerProviderStateMixin {
  static final _fadesIn = CheckboxLook.markOpacityWhenItEntersMotion;
  static final _grows = CheckboxLook.markScaleWhenItEntersMotion;
  static final _draws = CheckboxLook.markLengthMotion;
  static final _fadesOut = CheckboxLook.markOpacityWhenItLeavesMotion;
  static final _shrinks = CheckboxLook.markScaleWhenItLeavesMotion;

  /// The line draws itself after a delay. Both together are one movement, which goes evenly, and
  /// [_length] gives it its curve.
  static final _drawing = _draws.transition! as PmTimed;
  static final _whole = _draws.delay + _drawing.duration;
  static final _even = PmTimed(duration: _whole, curve: LookMotion.linear);

  late final _opacity = MovingValue(
    this,
    widget.isThere ? _fadesIn.to! : _fadesIn.from!,
    MovingKind.look,
  );
  late final _scale = MovingValue(
    this,
    widget.isThere ? _grows.to! : _grows.from!,
    MovingKind.place,
  );
  late final _time = MovingValue(
    this,
    widget.isThere ? 1 : 0,
    MovingKind.place,
  );

  /// Which of the two it is. It keeps its shape while it leaves.
  late var _isMixed = widget.isMixed;

  @override
  void dispose() {
    _opacity.dispose();
    _scale.dispose();
    _time.dispose();
    super.dispose();
  }

  /// How much of the line is drawn.
  double get _length {
    final since = _whole * _time.value - _draws.delay;
    final share = since.inMicroseconds / _drawing.duration.inMicroseconds;
    return curveAt(_drawing.curve, share.clamp(0, 1));
  }

  @override
  Widget build(BuildContext context) {
    final reduced = PmTheme.of(context).reduced;
    _scale.reduced = reduced;
    _time.reduced = reduced;
    if (widget.isThere) {
      _isMixed = widget.isMixed;
      // While it still leaves, it turns round and has its line.
      if (_opacity.value == 0) _time.jump(0);
      _opacity.to(_fadesIn.to!, _fadesIn.transition!);
      _scale.to(_grows.to!, _grows.transition!);
      _time.to(1, _even);
    } else {
      _opacity.to(_fadesOut.to!, _fadesOut.transition!);
      _scale.to(_shrinks.to!, _shrinks.transition!);
    }
    return ListenableBuilder(
      listenable: Listenable.merge([_opacity, _scale, _time]),
      builder: (context, _) => CustomPaint(
        size: Size.square(widget.look.markSize()),
        painter: _MarkPainter(
          // While it leaves, nothing is chosen any more, but its colour stays.
          color: widget.look.markColor(
            choices: {_isMixed ? LookChoice.mixed : LookChoice.checked},
          )!,
          lineWidth: widget.look.markLineWidth(),
          isMixed: _isMixed,
          opacity: _opacity.value,
          scale: _scale.value,
          length: _length,
        ),
      ),
    );
  }
}

class _MarkPainter extends CustomPainter {
  const _MarkPainter({
    required this.color,
    required this.lineWidth,
    required this.isMixed,
    required this.opacity,
    required this.scale,
    required this.length,
  });

  final Color color;
  final double lineWidth;
  final bool isMixed;
  final double opacity;
  final double scale;

  /// The share of its line that is drawn.
  final double length;

  /// The drawings on their grid of 12, as on the other two platforms. The contract gives the second one its
  /// length of 8 in words only.
  static const _check = [Offset(2.5, 6.5), Offset(5, 9), Offset(9.5, 3.5)];
  static const _line = [Offset(2, 6), Offset(10, 6)];

  @override
  void paint(Canvas canvas, Size size) {
    if (opacity <= 0 || length <= 0) return;
    final whole = Path()..addPolygon(isMixed ? _line : _check, false);
    final drawn = Path();
    for (final line in whole.computeMetrics()) {
      drawn.addPath(line.extractPath(0, line.length * length), Offset.zero);
    }
    final middle = size.center(Offset.zero);
    canvas
      ..save()
      ..translate(middle.dx, middle.dy)
      ..scale(scale)
      ..translate(-middle.dx, -middle.dy)
      ..drawPath(
        drawn,
        Paint()
          ..color = color.withValues(alpha: color.a * opacity)
          ..style = PaintingStyle.stroke
          ..strokeWidth = lineWidth
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_MarkPainter before) =>
      color != before.color ||
      lineWidth != before.lineWidth ||
      isMixed != before.isMixed ||
      opacity != before.opacity ||
      scale != before.scale ||
      length != before.length;
}
