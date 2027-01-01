import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Draws the caret of the [EditableText] in here, as wide as the kit has it.
///
/// Flutter gives room to a caret of 2 beside the text, and scrolls by it. With another width the letters would
/// stand elsewhere, and in another way for a text from right to left. So the [EditableText] keeps its caret of 2,
/// in the colour of [hidden], and this one is drawn on its place. It is whole at an edge at which the text is cut.
///
/// While a finger on the space bar of an iPhone moves the caret, Flutter draws both that one and the one that it left.
class Caret extends SingleChildRenderObjectWidget {
  const Caret({
    super.key,
    required this.editable,
    required this.width,
    required this.color,
    required EditableText super.child,
  });

  /// The [EditableText] in here.
  final GlobalKey<EditableTextState> editable;

  final double width;

  final Color color;

  /// For the [EditableText]. Nobody sees it, but Flutter takes it for the caret that follows a finger.
  static Color hidden(Color color) => color.withValues(alpha: 0);

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderCaret(editable, width, color);

  @override
  void updateRenderObject(BuildContext context, RenderObject renderObject) =>
      (renderObject as _RenderCaret)
        .._editable = editable
        .._width = width
        .._color = color
        ..markNeedsPaint();
}

class _RenderCaret extends RenderProxyBox {
  _RenderCaret(this._editable, this._width, this._color);

  GlobalKey<EditableTextState> _editable;
  double _width;
  Color _color;

  /// What draws only the caret of Flutter anew, or only tells its [RenderEditable].
  Listenable? _heard;

  void _hear(Listenable? next) {
    _heard?.removeListener(markNeedsPaint);
    _heard = next?..addListener(markNeedsPaint);
  }

  @override
  void detach() {
    _hear(null);
    super.detach();
  }

  /// Whether the caret followed a finger when this was painted.
  var _floats = false;
  var _follows = false;

  /// Flutter tells nobody when a finger takes the caret. So this looks after each frame that is drawn anyway.
  void _follow(RenderEditable text) {
    if (defaultTargetPlatform != TargetPlatform.iOS || _follows) return;
    _follows = text.hasFocus;
    if (!_follows) return;
    SchedulerBinding.instance.addPostFrameCallback((_) {
      _follows = false;
      if (!attached || !text.attached) return;
      text.floatingCursorOn == _floats ? _follow(text) : markNeedsPaint();
    });
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    final text = _editable.currentState!.renderEditable;
    // Another widget may exchange both at any time.
    _hear(Listenable.merge([text.showCursor, text.offset]));
    // Below the letters, as Flutter does it.
    _paintCaret(context.canvas, text, offset);
    super.paint(context, offset);
  }

  void _paintCaret(Canvas canvas, RenderEditable text, Offset offset) {
    _floats = text.floatingCursorOn;
    _follow(text);
    final selection = text.selection;
    if (_floats ||
        !text.showCursor.value ||
        selection == null ||
        !selection.isValid ||
        !selection.isCollapsed) {
      return;
    }
    final place = _placeIn(text, selection.extent);
    final pixel = 1 / text.devicePixelRatio;
    final room = Offset.zero & text.size;
    // The user has scrolled it away.
    if (place.right <= room.left ||
        place.left >= room.right ||
        place.intersect(room).height <= pixel) {
      return;
    }
    final start = offset + text.localToGlobal(Offset.zero, ancestor: this);
    canvas
      ..save()
      // Only a line that is half out of the room of a Textarea is cut, above or below.
      ..clipRect(
        Rect.fromLTRB(
          place.left - pixel,
          room.top - pixel / 2,
          place.right + pixel,
          room.bottom + pixel / 2,
        ).shift(start),
        doAntiAlias: false,
      )
      ..drawRect(place.shift(start), Paint()..color = _color)
      ..restore();
  }

  /// At the edge of the letters beside it, on a whole pixel.
  Rect _placeIn(RenderEditable text, TextPosition at) {
    final its = text.getLocalRectForCaret(at);
    final left = _isLeftOfEdge(text, at, its) ? its.right - _width : its.left;
    final x = text.localToGlobal(Offset(left, its.top)).dx;
    final ratio = text.devicePixelRatio;
    final onPixel = (x * ratio).round() / ratio - x;
    return Rect.fromLTWH(left + onPixel, its.top, _width, its.height);
  }

  /// In a text from right to left, the caret ends at the edge of a letter, and else it begins there. Flutter keeps
  /// that for itself, but its caret of 2 lies at the one or at the other side of such an edge.
  bool _isLeftOfEdge(RenderEditable text, TextPosition at, Rect its) {
    final letters = CharacterBoundary(text.plainText);
    for (final beside in [at.offset, at.offset - 1]) {
      final TextRange(:start, :end) = letters.getTextBoundaryAt(beside);
      if (start < 0 || end < 0 || start == end) continue;
      final boxes = text.getBoxesForSelection(
        TextSelection(baseOffset: start, extentOffset: end),
      );
      for (final box in boxes) {
        final edge = beside == at.offset ? box.right : box.left;
        final isOnLine = box.top < its.bottom && box.bottom > its.top;
        // The caret of Flutter was moved to a whole pixel, by a half one at most.
        if (box.direction == TextDirection.rtl &&
            isOnLine &&
            (edge - its.right).abs() < 0.75) {
          return true;
        }
      }
    }
    return false;
  }
}
