import 'dart:math' as math;

import 'package:flutter/widgets.dart';

/// Stands around an [EditableText] whose caret is thinner than the 2 that Flutter gives it, so that its text
/// stands, wraps and is cut where it is with those 2.
///
/// Flutter keeps room for the caret at the right of the text, so what the caret does not take stands there.
class CaretRoom extends StatelessWidget {
  const CaretRoom({
    super.key,
    required this.caret,
    required this.editable,
    required this.isOneLine,
    required this.child,
  });

  /// How wide the caret is.
  final double caret;

  final GlobalKey<EditableTextState> editable;

  /// A line that is too long is cut at the edge of all the room. The [EditableText] is not that wide, so it
  /// cuts nothing itself then.
  final bool isOneLine;

  /// The [EditableText], with [clip].
  final Widget child;

  static const _flutters = 2.0;

  /// What the [EditableText] in here cuts itself.
  static Clip clip({required bool isOneLine}) =>
      isOneLine ? Clip.none : Clip.hardEdge;

  @override
  Widget build(BuildContext context) {
    final text = Padding(
      padding: EdgeInsets.only(right: math.max(0, _flutters - caret)),
      child: child,
    );
    return isOneLine
        ? ClipRect(clipper: _LongLine(editable), child: text)
        : text;
  }
}

/// Cuts a line that does not fit, and leaves one that fits as it is: its letters may reach a little out of it.
class _LongLine extends CustomClipper<Rect> {
  const _LongLine(this.editable);

  final GlobalKey<EditableTextState> editable;

  @override
  Rect getClip(Size size) {
    final all = Offset.zero & size;
    final isLong = editable.currentState!.renderEditable.maxScrollExtent > 0;
    return isLong ? all : all.inflate(size.longestSide);
  }

  /// Each build may have brought another text.
  @override
  bool shouldReclip(_LongLine before) => true;
}
