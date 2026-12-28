import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../shared/part.dart';
import '../shared/spinner_ring.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Shows that something takes time and cannot say how long, as in `PmSpinner(label: 'Loading models')`.
/// It has the colour of the text around it.
class PmSpinner extends StatelessWidget {
  const PmSpinner({super.key, this.size = SpinnerDefaults.size, this.label});

  final PmSpinnerSize size;

  /// What is announced. Without it, the word `loading` of the theme: "Loading".
  final String? label;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    return Part(
      'spinner',
      child: Semantics(
        container: true,
        role: SemanticsRole.status,
        label: label ?? theme.words.loading,
        child: spinnerRing(theme, _lookOf(theme).spinnerSize(size: size)),
      ),
    );
  }
}

SpinnerLook _lookOf(PmThemeData theme) =>
    SpinnerLook(theme.colors, theme.text, theme.iconScale);

/// The ring of Spinner alone, [size] wide as the look of a component gives it, for use inside another component. That component
/// announces itself as busy, so the ring is not announced.
SpinnerRing spinnerRing(PmThemeData theme, double size) {
  final look = _lookOf(theme);
  return SpinnerRing(
    size: size,
    look: RingLook(
      trackWidth: look.trackLineWidth(),
      trackOpacity: look.trackOpacity(),
      arcWidth: look.arcLineWidth(),
      arcOpacity: look.arcOpacity(),
      turn: SpinnerLook.spinnerTurnMotion,
      pulse: SpinnerLook.spinnerOpacityMotion,
    ),
  );
}
