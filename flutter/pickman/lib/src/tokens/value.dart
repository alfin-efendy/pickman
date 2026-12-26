import 'dart:ui';

/// The four numbers of a cubic bezier curve.
class PmCubic {
  const PmCubic(this.x1, this.y1, this.x2, this.y2);

  final double x1;
  final double y1;
  final double x2;
  final double y2;
}

/// A shadow, with the parts the design writes: offset, blur, spread and colour.
class PmBoxShadow {
  const PmBoxShadow({
    required this.color,
    required this.offsetX,
    required this.offsetY,
    required this.blur,
    required this.spread,
  });

  final Color color;
  final double offsetX;
  final double offsetY;
  final double blur;
  final double spread;
}
