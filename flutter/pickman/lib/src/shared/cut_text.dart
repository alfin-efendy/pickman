import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../theme/press_reach.dart';

/// A text of one line, which ends with an ellipsis where the room is too small. A screen reader gets
/// all of it. Who asks how narrow it may get is told that it needs nothing.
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
  @override
  double computeMinIntrinsicWidth(double height) => 0;
}
