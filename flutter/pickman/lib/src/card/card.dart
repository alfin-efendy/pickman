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

  /// The main content of the card. Several entries in a [Column] have a gap of 16 between them.
  final Widget content;

  /// Below the content.
  final Widget? footer;

  final PmCardVariant variant;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = CardLook(theme.colors, theme.text, theme.iconScale);
    final hasHeader = title != null || description != null || action != null;

    // As wide as they want to be, up to the width of the card.
    Widget atStart(Widget child) => Align(
      alignment: AlignmentDirectional.centerStart,
      heightFactor: 1,
      child: child,
    );
    final sections = <Widget>[
      if (hasHeader)
        Part(
          'header',
          child: Row(
            spacing: look.headerGap(),
            children: [
              Expanded(
                child: Part(
                  'texts',
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: look.textsGap(),
                    children: [
                      if (title case final title?)
                        Part(
                          'title',
                          child: Semantics(
                            header: true,
                            headingLevel: level.toInt(),
                            child: Text(
                              title,
                              style: look.titleText().style.copyWith(
                                color: look.titleColor(),
                              ),
                            ),
                          ),
                        ),
                      if (description case final description?)
                        Part(
                          'description',
                          child: Text(
                            description,
                            style: look.descriptionText().style.copyWith(
                              color: look.descriptionColor(),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              if (action case final action?) Part('action', child: action),
            ],
          ),
        ),
      Part('content', child: atStart(content)),
      if (footer case final footer?) Part('footer', child: atStart(footer)),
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
            spacing: look.cardGap(),
            children: sections,
          ),
        ),
      ),
    );
  }
}
