/// The curve of a movement that takes a fixed time. Its cases stand in `design/vectors/curves.json`.
/// Flutter has a `Cubic` of its own, but it stops searching too early to meet them.
library;

import '../tokens/value.dart';

/// The value of a curve at a share of its duration: exactly 0 up to the start, exactly 1 from the
/// end on. `x1` and `x2` of the curve lie between 0 and 1.
double curveAt(PmCubic points, double share) {
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  return _coordinate(points.y1, points.y2, _parameterAt(points, share));
}

/// How fast the value of a curve grows with the share. Where the curve stands upright, 0, not infinite.
double curveSlopeAt(PmCubic points, double share) {
  final u = _parameterAt(points, share.clamp(0, 1));
  final across = _growth(points.x1, points.x2, u);
  return across > 1e-6 ? _growth(points.y1, points.y2, u) / across : 0;
}

/// One coordinate of the curve at [u], its own parameter, for the control points [first] and [second].
double _coordinate(double first, double second, double u) {
  final rest = 1 - u;
  return 3 * rest * rest * u * first + 3 * rest * u * u * second + u * u * u;
}

/// How fast [_coordinate] grows with [u].
double _growth(double first, double second, double u) {
  final rest = 1 - u;
  return 3 * rest * rest * first +
      6 * rest * u * (second - first) +
      3 * u * u * (1 - second);
}

/// The parameter at which the curve has the x of [share], found by halving the interval 50 times.
double _parameterAt(PmCubic points, double share) {
  var low = 0.0;
  var high = 1.0;
  for (var step = 0; step < 50; step++) {
    final middle = (low + high) / 2;
    if (_coordinate(points.x1, points.x2, middle) < share) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return (low + high) / 2;
}
