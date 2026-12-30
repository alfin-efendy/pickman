import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../theme/press_reach.dart';

/// A text of one line, which ends with an ellipsis where the room is too small. A screen reader gets
/// all of it. When not one letter fits with the ellipsis, that stands alone.
class CutText extends StatelessWidget {
  const CutText(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => _GivesWay(
    child: Text(
      text,
      maxLines: 1,
      softWrap: false,
      overflow: TextOverflow.ellipsis,
    ),
  );
}

class _GivesWay extends SingleChildRenderObjectWidget {
  const _GivesWay({required super.child});

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderGivesWay();
}

/// Flutter says that a text needs the room of its longest word, also when it may be cut within that.
class _RenderGivesWay extends RenderProxyBox implements HearsNothing {
  RenderParagraph get _paragraph {
    // Text may put a mouse region around its paragraph where text can be selected.
    var box = child!;
    while (box is RenderProxyBox) {
      box = box.child!;
    }
    return box as RenderParagraph;
  }

  TextPainter _ellipsis(RenderParagraph paragraph) => TextPainter(
    text: TextSpan(text: '…', style: paragraph.text.style),
    textDirection: paragraph.textDirection,
    textScaler: paragraph.textScaler,
    locale: paragraph.locale,
    textHeightBehavior: paragraph.textHeightBehavior,
  )..layout();

  @override
  double computeMinIntrinsicWidth(double height) {
    final mark = _ellipsis(_paragraph);
    final width = mark.width;
    mark.dispose();
    return math.min(width, child!.getMaxIntrinsicWidth(height));
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    final paragraph = _paragraph;
    if (size.isEmpty || !paragraph.didExceedMaxLines) {
      return super.paint(context, offset);
    }
    final all = TextSelection(
      baseOffset: 0,
      extentOffset: paragraph.text.toPlainText().length,
    );
    if (paragraph.getBoxesForSelection(all).isNotEmpty) {
      return super.paint(context, offset);
    }
    // Flutter paints nothing in this case. Keep the paragraph for its semantics, and draw only the mark.
    // A text beside an Input may have even less room than that.
    final mark = _ellipsis(paragraph);
    final canvas = context.canvas;
    canvas
      ..save()
      ..translate(offset.dx, offset.dy)
      ..scale(math.min(1, size.width / mark.width), 1);
    mark.paint(
      canvas,
      Offset(
        math.max(0, (size.width - mark.width) / 2),
        (size.height - mark.height) / 2,
      ),
    );
    canvas.restore();
    mark.dispose();
  }
}
