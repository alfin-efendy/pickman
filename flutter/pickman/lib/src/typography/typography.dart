import 'package:flutter/widgets.dart';

import '../shared/part.dart';
import '../shared/text_style.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Text in one of the kit's styles.
class PmTypography extends StatelessWidget {
  const PmTypography({
    super.key,
    required this.text,
    this.variant = TypographyDefaults.variant,
    this.tone = TypographyDefaults.tone,
    this.level,
    this.maxLines,
  });

  /// The visible text.
  final String text;

  final PmTypographyVariant variant;
  final PmTypographyTone tone;

  /// 1 to 6. Makes it a heading for screen readers.
  final num? level;

  /// The text ends with an ellipsis after this many lines.
  final num? maxLines;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = TypographyLook(theme.colors, theme.text, theme.iconScale);
    final lookText = look.textText(variant: variant);
    final color = look.textColor(tone: tone);
    final style = lookText.style.copyWith(color: color);
    final lines = maxLines?.toInt();
    final isClamped = lines != null && lines > 0;

    Widget textWidget = Text(
      text,
      style: style,
      maxLines: isClamped ? lines : null,
      overflow: isClamped ? TextOverflow.ellipsis : null,
    );

    // When clamped, announce the whole text to screen readers.
    if (isClamped) {
      textWidget = Semantics(
        label: text,
        excludeSemantics: true,
        child: textWidget,
      );
    }

    if (level != null) {
      textWidget = Semantics(
        header: true,
        headingLevel: level!.toInt(),
        child: textWidget,
      );
    }

    return Part('text', child: textWidget);
  }
}
