/// The accent rule: one colour becomes a family of eight. The rule stands in
/// `docs/specs/2026-12-26-ui-kit-foundation/contracts/accent-rule.md`, its cases in
/// `design/vectors/accent.json`. `web/svelte/src/behavior/accent.ts` is the same rule for the
/// generator and the web.
library;

import 'dart:math' as math;
import 'dart:ui';

/// The two colours that a part can stand on: `background` and `card` of one mode.
class PmSurfaces {
  const PmSurfaces({required this.page, required this.card});

  final Color page;
  final Color card;
}

/// The eight roles of one colour in one mode. [tint] and [tintHover] carry an alpha.
class PmAccentFamily {
  const PmAccentFamily({
    required this.fill,
    required this.on,
    required this.hover,
    required this.pressed,
    required this.tint,
    required this.tintHover,
    required this.text,
    required this.outline,
  });

  final Color fill;
  final Color on;
  final Color hover;
  final Color pressed;
  final Color tint;
  final Color tintHover;
  final Color text;
  final Color outline;
}

/// The eight roles of one colour, in one mode. The alpha of [fill] is ignored.
PmAccentFamily accentFamily(Color fill, PmSurfaces surfaces, Brightness mode) {
  final base = _rgbOf(fill);
  final page = _rgbOf(surfaces.page);
  final card = _rgbOf(surfaces.card);
  final blackOn = _contrast(base, _black) >= _contrast(base, _white);
  final (on, away) = blackOn ? (_black, _white) : (_white, _black);
  final target = _contrast(on, _mix(base, page, 0.2)) >= 4.5 ? page : away;

  final tint = _byte(0.1 * 255);
  final tintHover = _byte(0.16 * 255);
  final below = [
    for (final surface in [page, card]) ...[
      surface,
      _mix(surface, base, tint / 255),
      _mix(surface, base, tintHover / 255),
    ],
  ];

  return PmAccentFamily(
    fill: _colorOf(base),
    on: _colorOf(on),
    hover: _colorOf(_mix(base, target, 0.1)),
    pressed: _colorOf(_mix(base, target, 0.2)),
    tint: _colorOf(base, tint),
    tintHover: _colorOf(base, tintHover),
    text: _colorOf(_moveLightness(base, below, 4.5, mode)),
    outline: _colorOf(_moveLightness(base, below, 3, mode)),
  );
}

/// An opaque sRGB colour with 8 bits per channel, which is what the rule measures.
typedef _Rgb = ({int r, int g, int b});

const _Rgb _black = (r: 0, g: 0, b: 0);
const _Rgb _white = (r: 255, g: 255, b: 255);

_Rgb _rgbOf(Color color) {
  final bits = color.toARGB32();
  return (r: (bits >> 16) & 0xff, g: (bits >> 8) & 0xff, b: bits & 0xff);
}

Color _colorOf(_Rgb color, [int alpha = 255]) =>
    Color.fromARGB(alpha, color.r, color.g, color.b);

/// Rounded to 8 bits, and kept between 0 and 255.
int _byte(double value) => value.round().clamp(0, 255);

/// A channel in linear light.
double _linear(int channel) {
  final v = channel / 255;
  if (v <= 0.04045) return v / 12.92;
  return math.pow((v + 0.055) / 1.055, 2.4).toDouble();
}

/// A channel in linear light, as sRGB writes it.
double _gamma(double value) {
  if (value <= 0.0031308) return value * 12.92;
  return 1.055 * math.pow(value, 1 / 2.4) - 0.055;
}

double _luminance(_Rgb color) =>
    0.2126 * _linear(color.r) +
    0.7152 * _linear(color.g) +
    0.0722 * _linear(color.b);

/// The contrast ratio of WCAG 2.2, from 1 to 21.
double _contrast(_Rgb a, _Rgb b) {
  final (left, right) = (_luminance(a), _luminance(b));
  return (math.max(left, right) + 0.05) / (math.min(left, right) + 0.05);
}

/// `a × (1 − share) + b × share` per channel, on the sRGB values as they are written, rounded to
/// 8 bits. It is also what [b] with the alpha [share] looks like over [a].
_Rgb _mix(_Rgb a, _Rgb b, double share) {
  int channel(int a, int b) => _byte(a * (1 - share) + b * share);
  return (r: channel(a.r, b.r), g: channel(a.g, b.g), b: channel(a.b, b.b));
}

/// Lightness, chroma and hue, with the constants of https://bottosson.github.io/posts/oklab/.
typedef _Oklch = ({double l, double c, double h});

_Oklch _toOklch(_Rgb color) {
  final (r, g, b) = (_linear(color.r), _linear(color.g), _linear(color.b));
  double root(double value) => math.pow(value, 1 / 3).toDouble();
  final l = root(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  final m = root(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  final s = root(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  final okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  final okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return (
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: math.sqrt(okA * okA + okB * okB),
    h: math.atan2(okB, okA),
  );
}

List<double> _toLinear(_Oklch color) {
  final a = color.c * math.cos(color.h);
  final b = color.c * math.sin(color.h);
  double cube(double value) => value * value * value;
  final l = cube(color.l + 0.3963377774 * a + 0.2158037573 * b);
  final m = cube(color.l - 0.1055613458 * a - 0.0638541728 * b);
  final s = cube(color.l - 0.0894841775 * a - 1.291485548 * b);
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

bool _isInsideSrgb(_Oklch color) =>
    _toLinear(color).every((v) => v >= -1e-4 && v <= 1 + 1e-4);

/// The colour in sRGB. Lightness and hue are kept; chroma is lowered by halving 30 times until the
/// colour exists in sRGB, and what is left is clipped.
_Rgb _fromOklch(_Oklch color) {
  var inside = color;
  if (!_isInsideSrgb(color)) {
    var low = 0.0;
    var high = color.c;
    for (var step = 0; step < 30; step++) {
      final middle = (low + high) / 2;
      if (_isInsideSrgb((l: color.l, c: middle, h: color.h))) {
        low = middle;
      } else {
        high = middle;
      }
    }
    inside = (l: color.l, c: low, h: color.h);
  }
  final [r, g, b] = [
    for (final v in _toLinear(inside)) _byte(_gamma(v.clamp(0, 1)) * 255),
  ];
  return (r: r, g: g, b: b);
}

/// [fill] with its lightness moved until it reaches [minimum] on every surface: down in light, up in
/// dark. Hue and chroma stay. The smallest move is found by halving the interval 40 times.
_Rgb _moveLightness(
  _Rgb fill,
  List<_Rgb> below,
  double minimum,
  Brightness mode,
) {
  bool reaches(_Rgb color) =>
      below.every((surface) => _contrast(color, surface) >= minimum);
  if (reaches(fill)) return fill;
  final (:l, :c, :h) = _toOklch(fill);
  final direction = mode == Brightness.light ? -1 : 1;
  _Rgb moved(double by) => _fromOklch((l: l + direction * by, c: c, h: h));
  var low = 0.0;
  var high = mode == Brightness.light ? l : 1 - l;
  for (var step = 0; step < 40; step++) {
    final middle = (low + high) / 2;
    if (reaches(moved(middle))) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return moved(high);
}
