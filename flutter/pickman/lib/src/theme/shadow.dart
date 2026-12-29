import 'dart:math' as math;

import 'package:flutter/painting.dart';

import '../tokens/value.dart';

/// A shadow of the tokens as Flutter draws it. The tokens write the blur of CSS, whose standard
/// deviation is half of it. Flutter makes its own from a radius, so the radius is worked out
/// backwards.
BoxShadow boxShadow(PmBoxShadow shadow) => BoxShadow(
  color: shadow.color,
  offset: Offset(shadow.offsetX, shadow.offsetY),
  // The inverse of Shadow.convertRadiusToSigma.
  blurRadius: math.max(0, (shadow.blur / 2 - 0.5) / 0.57735),
  spreadRadius: shadow.spread,
);
