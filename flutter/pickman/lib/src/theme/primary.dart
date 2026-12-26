import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';

import '../behavior/accent.dart';
import '../tokens/tokens.dart';

/// The accent of an application: one colour, or a pair for light and dark. The kit works out the text
/// on it, its hover and pressed fills, and its versions for text and for lines. It has no
/// transparency; one that has some is refused.
@immutable
class PmPrimary {
  const PmPrimary(Color color) : light = color, dark = color;

  const PmPrimary.pair({required this.light, required this.dark});

  final Color light;
  final Color dark;

  @override
  bool operator ==(Object other) =>
      other is PmPrimary && other.light == light && other.dark == dark;

  @override
  int get hashCode => Object.hash(light, dark);
}

/// The first colour of [primary] that has transparency, or null when both can be used.
Color? transparentIn(PmPrimary primary) {
  for (final color in [primary.light, primary.dark]) {
    if (color.toARGB32() >>> 24 != 0xFF) return color;
  }
  return null;
}

/// A colour as CSS writes it, with its alpha at the end.
String written(Color color) {
  final argb = color.toARGB32().toRadixString(16).padLeft(8, '0');
  return '#${argb.substring(2)}${argb.substring(0, 2)}';
}

/// The colours of one mode with [fill] as their accent. `selection` belongs to it too: the accent
/// rule gives it as the fill with a quarter of its strength.
PmColors withPrimary(PmColors base, Color fill, Brightness mode) {
  final primary = accentFamily(
    fill,
    PmSurfaces(page: base.background, card: base.card),
    mode,
  );
  return PmColors(
    background: base.background,
    card: base.card,
    foreground: base.foreground,
    mutedForeground: base.mutedForeground,
    border: base.border,
    borderStrong: base.borderStrong,
    outline: base.outline,
    ring: base.ring,
    hover: base.hover,
    pressed: base.pressed,
    scrim: base.scrim,
    primaryFill: primary.fill,
    primaryOn: primary.on,
    primaryHover: primary.hover,
    primaryPressed: primary.pressed,
    primaryTint: primary.tint,
    primaryTintHover: primary.tintHover,
    primaryText: primary.text,
    primaryOutline: primary.outline,
    destructiveFill: base.destructiveFill,
    destructiveOn: base.destructiveOn,
    destructiveHover: base.destructiveHover,
    destructivePressed: base.destructivePressed,
    destructiveTint: base.destructiveTint,
    destructiveTintHover: base.destructiveTintHover,
    destructiveText: base.destructiveText,
    destructiveOutline: base.destructiveOutline,
    successFill: base.successFill,
    successOn: base.successOn,
    successHover: base.successHover,
    successPressed: base.successPressed,
    successTint: base.successTint,
    successTintHover: base.successTintHover,
    successText: base.successText,
    successOutline: base.successOutline,
    warningFill: base.warningFill,
    warningOn: base.warningOn,
    warningHover: base.warningHover,
    warningPressed: base.warningPressed,
    warningTint: base.warningTint,
    warningTintHover: base.warningTintHover,
    warningText: base.warningText,
    warningOutline: base.warningOutline,
    selection: primary.fill.withAlpha((0.25 * 255).round()),
  );
}
