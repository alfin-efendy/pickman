import 'package:flutter/widgets.dart';

import '../shared/part.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// One row: a title with a description, media before it and actions after it.
class PmItem extends StatelessWidget {
  const PmItem({
    super.key,
    required this.title,
    this.description,
    this.media,
    this.actions,
    this.variant = ItemDefaults.variant,
    this.orientation = ItemDefaults.orientation,
  });

  /// The main text.
  final String title;

  /// Below the title, in a smaller style.
  final String? description;

  /// Before the text.
  final Widget? media;

  /// After the text, or below it in the vertical orientation.
  final List<Widget>? actions;

  final PmItemVariant variant;

  /// `responsive` is vertical in Flutter and below `compact`.
  final PmItemOrientation orientation;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = ItemLook(theme.colors, theme.text, theme.iconScale);
    final gap = look.itemGap(orientation: orientation);
    // In Flutter, `responsive` always behaves as vertical (the ticket says so: "A row with
    // responsive always stands in a column here.").
    final isVertical =
        orientation == PmItemOrientation.vertical ||
        orientation == PmItemOrientation.responsive;

    final texts = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Part(
          'title',
          child: Text(
            title,
            style: look.titleText().style.copyWith(color: look.titleColor()),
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
    );

    final actionsWidget = actions != null && actions!.isNotEmpty
        ? Part(
            'actions',
            child: Row(mainAxisSize: MainAxisSize.min, children: actions!),
          )
        : null;

    Widget body;
    if (isVertical) {
      // Vertical layout: media and texts in a row, actions below spanning full width.
      body = Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              if (media != null) ...[
                Part('media', child: media!),
                SizedBox(width: gap),
              ],
              Expanded(child: texts),
            ],
          ),
          if (actionsWidget != null) ...[
            SizedBox(height: ItemLook.actionsGap),
            actionsWidget,
          ],
        ],
      );
    } else {
      // Horizontal layout: media, texts, actions side by side.
      body = Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          if (media != null) ...[
            Part('media', child: media!),
            SizedBox(width: gap),
          ],
          Expanded(child: texts),
          if (actionsWidget != null) ...[SizedBox(width: gap), actionsWidget],
        ],
      );
    }

    return Part(
      'item',
      child: Surface(
        radius: look.itemRadius(variant: variant),
        fill: look.itemFill(variant: variant),
        line: look.itemLine(variant: variant),
        lineWidth: look.itemLineWidth(),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: look.itemPaddingX(variant: variant),
            vertical: look.itemPaddingY(variant: variant),
          ),
          child: body,
        ),
      ),
    );
  }
}
