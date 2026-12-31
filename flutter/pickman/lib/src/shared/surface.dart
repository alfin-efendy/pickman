/// What a control is drawn with: the ground of a part, and the colour of what stands on it.
library;

import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../theme/moving.dart';
import '../theme/shadow.dart';
import '../theme/theme.dart';
import '../tokens/tokens.dart';
import '../tokens/value.dart';

const _nothing = Color(0x00000000);

/// How a colour changes where the contract does not say anything else.
final _fade = PmTimed(
  duration: PmMotion.base.durationD160,
  curve: PmMotion.base.curveStandard,
);

/// The ground of a part: its [shadow], its [fill], its [line] inside the edge and its focus line, the
/// [ring], outside it. None of them takes room. A colour that is null is not drawn. The fill and the line fade
/// to their next colour, and the ring is there at once.
class Surface extends StatefulWidget {
  const Surface({
    super.key,
    required this.radius,
    this.shadow,
    this.fill,
    this.fillMotion,
    this.line,
    this.lineMotion,
    this.lineWidth = 0,
    this.ring,
    this.ringWidth = 0,
    this.ringGap = 0,
    this.child,
  });

  final double radius;
  final PmBoxShadow? shadow;
  final Color? fill;

  /// How the fill fades, when the contract gives it a movement of its own.
  final PmTransition? fillMotion;

  final Color? line;

  /// The same for the line.
  final PmTransition? lineMotion;

  /// Whoever gives a [line] says this too: without it, none is drawn.
  final double lineWidth;

  final Color? ring;
  final double ringWidth;

  /// Between the edge and the ring.
  final double ringGap;

  final Widget? child;

  @override
  State<Surface> createState() => _SurfaceState();
}

class _SurfaceState extends State<Surface> with TickerProviderStateMixin {
  late final _fill = MovingColor(this);
  late final _line = MovingColor(this);

  @override
  void dispose() {
    _fill.dispose();
    _line.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = PmTheme.of(context).colors;
    _fill.to(
      widget.fill ?? _nothing,
      widget.fillMotion ?? _fade,
      colors: colors,
    );
    _line.to(
      widget.line ?? _nothing,
      widget.lineMotion ?? _fade,
      colors: colors,
    );
    return CustomPaint(
      painter: _SurfacePainter(widget, _fill, _line),
      child: widget.child,
    );
  }
}

class _SurfacePainter extends CustomPainter {
  _SurfacePainter(this.surface, this.fill, this.line)
    : super(repaint: Listenable.merge([fill, line]));

  final Surface surface;
  final MovingColor fill;
  final MovingColor line;

  @override
  void paint(Canvas canvas, Size size) {
    if (surface.shadow case final shadow?) {
      final edge = RRect.fromRectAndRadius(
        Offset.zero & size,
        Radius.circular(surface.radius),
      );
      final BoxShadow(:offset, :spreadRadius, :toPaint) = boxShadow(shadow);
      canvas.drawRRect(edge.shift(offset).inflate(spreadRadius), toPaint());
    }
    paintGround(
      canvas,
      size,
      radius: surface.radius,
      fill: fill.value,
      line: line.value,
      lineWidth: surface.lineWidth,
      ring: surface.ring,
      ringWidth: surface.ringWidth,
      ringGap: surface.ringGap,
    );
  }

  // A fade asks for a new picture by itself.
  @override
  bool shouldRepaint(_SurfacePainter before) =>
      surface.radius != before.surface.radius ||
      surface.shadow != before.surface.shadow ||
      surface.lineWidth != before.surface.lineWidth ||
      surface.ring != before.surface.ring ||
      surface.ringWidth != before.surface.ringWidth ||
      surface.ringGap != before.surface.ringGap;
}

/// Draws the ground of a part, as [Surface] does it.
void paintGround(
  Canvas canvas,
  Size size, {
  required double radius,
  required Color fill,
  required Color line,
  required double lineWidth,
  required Color? ring,
  required double ringWidth,
  required double ringGap,
}) {
  final edge = RRect.fromRectAndRadius(
    Offset.zero & size,
    Radius.circular(radius),
  );
  if (fill.a > 0) canvas.drawRRect(edge, Paint()..color = fill);

  void stroke(Color color, double width, {required double outside}) =>
      canvas.drawRRect(
        // A stroke lies half on each side of its path.
        edge.inflate(outside + width / 2),
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = width,
      );
  if (line.a > 0 && lineWidth > 0) stroke(line, lineWidth, outside: -lineWidth);
  if (ring != null && ring.a > 0) stroke(ring, ringWidth, outside: ringGap);
}

/// Gives the texts, the icons and the ring of a Spinner in [child] one [color], which fades to the next
/// one. The texts have [style], and nothing of what is around them.
class ContentColor extends StatefulWidget {
  const ContentColor({
    super.key,
    required this.color,
    this.motion,
    this.style = const TextStyle(),
    required this.child,
  });

  final Color color;

  /// How it fades, when the contract gives it a movement of its own.
  final PmTransition? motion;

  final TextStyle style;
  final Widget child;

  @override
  State<ContentColor> createState() => _ContentColorState();
}

class _ContentColorState extends State<ContentColor>
    with SingleTickerProviderStateMixin {
  late final _color = MovingColor(this);

  @override
  void dispose() {
    _color.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _color.to(
      widget.color,
      widget.motion ?? _fade,
      colors: PmTheme.of(context).colors,
    );
    return AnimatedBuilder(
      animation: _color,
      child: widget.child,
      builder: (context, child) => DefaultTextStyle(
        style: widget.style.copyWith(color: _color.value),
        // An icon of the application may be an `Icon` of Flutter, which asks here.
        child: IconTheme.merge(
          data: IconThemeData(color: _color.value),
          child: child!,
        ),
      ),
    );
  }
}
