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

  /// After the text, or below it in the vertical orientation. One that takes all the width has it there.
  final List<Widget>? actions;

  final PmItemVariant variant;

  /// `responsive` is vertical in Flutter and below `compact`.
  final PmItemOrientation orientation;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = ItemLook(theme.colors, theme.text, theme.iconScale);
    final gap = look.itemGap(orientation: orientation);
    final isInColumn = switch (orientation) {
      PmItemOrientation.horizontal => false,
      PmItemOrientation.vertical || PmItemOrientation.responsive => true,
    };
    final actions = this.actions ?? const [];

    final texts = Part(
      'texts',
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: look.textsGap(),
        children: [
          Part(
            'title',
            child: Text(
              title,
              style: look.titleText().style.copyWith(color: look.titleColor()),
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
    );
    final row = Row(
      spacing: gap,
      children: [
        if (media case final media?) Part('media', child: media),
        Expanded(child: texts),
        if (!isInColumn && actions.isNotEmpty)
          Part(
            'actions',
            child: Row(
              mainAxisSize: MainAxisSize.min,
              // The contract names no other distance for actions.
              spacing: ItemLook.actionsGap,
              children: actions,
            ),
          ),
      ],
    );
    final body = isInColumn && actions.isNotEmpty
        ? Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: ItemLook.actionsGap,
            children: [
              row,
              Part(
                'actions',
                child: Wrap(
                  spacing: ItemLook.actionsGap,
                  runSpacing: ItemLook.actionsGap,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: actions,
                ),
              ),
            ],
          )
        : row;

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
