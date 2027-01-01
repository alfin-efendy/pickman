// The gallery shows what stands inside the kit, which pickman.dart does not export.
// ignore_for_file: implementation_imports
import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/theme/moving.dart';

/// What the frame of the gallery presses: a choice of a switch, or a link to a page. The kit has its
/// own Button, Toggle Group and Item; the frame stands before them and does not wait for them.
class Press extends StatefulWidget {
  const Press({
    super.key,
    required this.onPress,
    required this.child,
    this.chosen,
    this.wide = false,
  });

  final VoidCallback onPress;
  final Widget child;

  /// Whether this choice of a switch is on. Without it, this is a button.
  final bool? chosen;

  /// As wide as the parent and with the corners of a row, and not a pill.
  final bool wide;

  @override
  State<Press> createState() => _PressState();
}

class _PressState extends State<Press> with TickerProviderStateMixin {
  late final _fill = MovingColor(this);
  late final _line = MovingColor(this);
  late final _text = MovingColor(this);

  var _hovered = false;
  var _pressed = false;
  var _focused = false;

  @override
  void dispose() {
    for (final color in [_fill, _line, _text]) {
      color.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final PmThemeData(:colors, :space, :radius, :motion) = theme;
    final chosen = widget.chosen ?? false;
    final fade = PmTimed(
      duration: motion.durationD160,
      curve: motion.curveStandard,
    );
    _fill.to(
      chosen
          ? colors.primaryFill
          : _pressed
          ? colors.pressed
          : _hovered
          ? colors.hover
          : colors.hover.withAlpha(0),
      fade,
      colors: colors,
    );
    _line.to(
      chosen ? colors.primaryOutline : colors.borderStrong,
      fade,
      colors: colors,
    );
    _text.to(
      chosen ? colors.primaryOn : colors.foreground,
      fade,
      colors: colors,
    );
    final corner = widget.wide ? radius.row : radius.full;

    return Semantics(
      container: true,
      button: widget.chosen == null ? true : null,
      inMutuallyExclusiveGroup: widget.chosen == null ? null : true,
      checked: widget.chosen,
      child: FocusableActionDetector(
        mouseCursor: SystemMouseCursors.click,
        onShowHoverHighlight: (on) => setState(() => _hovered = on),
        onShowFocusHighlight: (on) => setState(() => _focused = on),
        actions: {
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) => widget.onPress(),
          ),
        },
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onPress,
          onTapDown: (_) => setState(() => _pressed = true),
          onTapUp: (_) => setState(() => _pressed = false),
          onTapCancel: () => setState(() => _pressed = false),
          // The press area is as high as a control on a phone, also around a lower pill.
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minWidth: PmControl.base.touchMd,
              minHeight: PmControl.base.touchMd,
            ),
            child: Center(
              widthFactor: widget.wide ? null : 1,
              heightFactor: 1,
              child: CustomPaint(
                foregroundPainter: _focused
                    ? _FocusLine(colors.ring, corner, space.s2)
                    : null,
                child: AnimatedBuilder(
                  animation: Listenable.merge([_fill, _line, _text]),
                  builder: (context, _) => Container(
                    constraints: BoxConstraints(
                      minHeight: widget.wide
                          ? PmControl.base.touchMd
                          : PmControl.base.touchSm,
                    ),
                    padding: EdgeInsets.symmetric(
                      horizontal: space.s16,
                      vertical: space.s4,
                    ),
                    decoration: BoxDecoration(
                      color: _fill.value,
                      border: Border.all(color: _line.value),
                      borderRadius: BorderRadius.circular(corner),
                    ),
                    child: DefaultTextStyle(
                      style: theme.text.label.copyWith(color: _text.value),
                      child: Center(
                        widthFactor: widget.wide ? null : 1,
                        heightFactor: 1,
                        child: widget.child,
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
}

/// The focus line of the kit: 2 wide, with a gap of 2 outside the edge, and with the corner of the
/// part plus 4.
class _FocusLine extends CustomPainter {
  const _FocusLine(this.color, this.corner, this.width);

  final Color color;
  final double corner;
  final double width;

  @override
  void paint(Canvas canvas, Size size) => canvas.drawRRect(
    // The middle of the line: the gap and half of its width.
    RRect.fromRectAndRadius(
      Offset.zero & size,
      Radius.circular(corner),
    ).inflate(width * 1.5),
    Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = width,
  );

  @override
  bool shouldRepaint(_FocusLine before) =>
      color != before.color || corner != before.corner || width != before.width;
}
