import 'dart:math' as math;

import 'package:flutter/widgets.dart';

import 'look.dart';
import 'part.dart';
import 'text_style.dart';

/// A text of a [ChoiceRow]: its words, its style and its colour.
typedef ChoiceText = ({String text, LookText style, Color color});

/// The row of a Checkbox and of an item of a Radio Group: the [mark], which is the square or the ring, and
/// the label with its description beside it. The first line of the text stands in the middle of the mark,
/// however many lines follow and however large the text is.
class ChoiceRow extends StatelessWidget {
  const ChoiceRow({
    super.key,
    required this.height,
    required this.gap,
    required this.textsGap,
    required this.mark,
    required this.markHeight,
    this.label,
    this.description,
    this.entry = '',
  });

  /// It is at least as high.
  final double height;

  /// Between the mark and the texts.
  final double gap;

  /// Between the label and the description.
  final double textsGap;

  final Widget mark;
  final double markHeight;

  /// Null when it is only announced.
  final ChoiceText? label;
  final ChoiceText? description;

  /// Behind the names of the parts, such as `/quick` for that item of a Radio Group.
  final String entry;

  @override
  Widget build(BuildContext context) {
    final first = label ?? description;
    // As high as the first line is with the text size of the user.
    final line = first == null
        ? markHeight
        : MediaQuery.textScalerOf(context).scale(first.style.size) *
              first.style.line /
              first.style.size;
    final middle = math.max(line, markHeight) / 2;
    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: height),
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        widthFactor: 1,
        heightFactor: 1,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: gap,
          children: [
            Padding(
              padding: EdgeInsets.only(top: middle - markHeight / 2),
              child: mark,
            ),
            if (first != null)
              Flexible(
                child: Padding(
                  padding: EdgeInsets.only(top: middle - line / 2),
                  child: Part(
                    'texts$entry',
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: textsGap,
                      children: [
                        if (label case final label?)
                          Part('label$entry', child: _text(label)),
                        if (description case final description?)
                          Part('description$entry', child: _text(description)),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  static Widget _text(ChoiceText text) =>
      Text(text.text, style: text.style.style.copyWith(color: text.color));
}
