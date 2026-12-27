import 'package:flutter/widgets.dart';

/// A text of one line, which ends with an ellipsis where the room is too small. A screen reader gets
/// all of it.
class CutText extends StatelessWidget {
  const CutText(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) =>
      Text(text, maxLines: 1, softWrap: false, overflow: TextOverflow.ellipsis);
}
