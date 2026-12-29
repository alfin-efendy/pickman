import 'package:flutter/widgets.dart';

import '../shared/part.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Groups what belongs together, as in `PmCard(title: 'Account', content: child)`.
class PmCard extends StatelessWidget {
  const PmCard({
    super.key,
    this.title,
    this.description,
    this.level = CardDefaults.level,
    this.action,
    required this.content,
    this.footer,
    this.variant = CardDefaults.variant,
  });

  /// The heading of the card.
  final String? title;

  /// Below the title, in a smaller style.
  final String? description;

  /// The heading level of the title, 1 to 6.
  final num level;

  /// At the end of the header, for example a Badge or a Button.
  final Widget? action;

  /// The main content of the card.
  final Widget content;

  /// Below the content.
  final Widget? footer;

  final PmCardVariant variant;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = CardLook(theme.colors, theme.text, theme.iconScale);
    final hasHeader = title != null || description != null || action != null;
    final gap = look.cardGap();

    final sections = <Widget>[
      if (hasHeader)
        Part(
          'header',
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (title != null)
                      Part(
                        'title',
                        child: Semantics(
                          header: true,
                          headingLevel: level.toInt(),
                          child: Text(
                            title!,
                            style: look.titleText().style.copyWith(
                              color: look.titleColor(),
                            ),
                          ),
                        ),
                      ),
                    if (description != null)
                      Part(
                        'description',
                        child: Text(
                          description!,
                          style: look.descriptionText().style.copyWith(
                            color: look.descriptionColor(),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              if (action != null)
                Padding(
                  padding: EdgeInsetsDirectional.only(start: look.headerGap()),
                  child: action!,
                ),
            ],
          ),
        ),
      content,
      if (footer != null) Part('footer', child: footer!),
    ];

    return Part(
      'card',
      child: Surface(
        radius: look.cardRadius(),
        fill: look.cardFill(variant: variant),
        line: look.cardLine(variant: variant),
        lineWidth: look.cardLineWidth(),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: look.cardPaddingX(),
            vertical: look.cardPaddingY(),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (index, section) in sections.indexed) ...[
                if (index > 0) SizedBox(height: gap),
                section,
              ],
            ],
          ),
        ),
      ),
    );
  }
}
