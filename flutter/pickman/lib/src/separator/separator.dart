import 'package:flutter/widgets.dart';

import '../shared/part.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// A line between two things. One that stands is as high as the row around it, when that row stretches what
/// stands in it, as with `CrossAxisAlignment.stretch` in an [IntrinsicHeight].
class PmSeparator extends StatelessWidget {
  const PmSeparator({
    super.key,
    this.orientation = SeparatorDefaults.orientation,
    this.decorative = SeparatorDefaults.decorative,
  });

  final PmSeparatorOrientation orientation;

  /// A decorative separator is not announced to screen readers.
  final bool decorative;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = SeparatorLook(theme.colors, theme.text, theme.iconScale);
    final color = look.lineFill();
    final isHorizontal = orientation == PmSeparatorOrientation.horizontal;

    Widget line;
    if (isHorizontal) {
      // A horizontal separator fills the width and is 1 px high.
      line = Container(
        height: look.lineHeight(orientation: orientation),
        color: color,
      );
    } else {
      // A vertical separator is as high as the row around it and 1 px wide.
      line = Container(
        width: look.lineWidth(orientation: orientation),
        color: color,
      );
    }

    // Flutter has no role for a separator (contract difference).
    return Part('line', child: line);
  }
}
