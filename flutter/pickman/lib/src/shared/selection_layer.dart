/// Where the handles and the toolbar of a text field stand, above everything on the page.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../behavior/placement.dart';
import '../tokens/tokens.dart';
import 'part.dart';

/// What stands in a [SelectionLayer].
enum SelectionSlot { start, end, toolbar }

/// What can be seen of a selection: each of its ends, and [around], which the toolbar keeps clear of. That is
/// null when all of it is out of view. Where nothing is selected, it is the place of the caret.
typedef SelectionView = ({bool start, bool end, Rect? around});

/// Draws the handles at the ends of what is selected in [editable], and [toolbar] beside it. It fills the whole
/// window, and hears a press only on these.
///
/// It looks where the text is while it paints. So they stand right in the same frame, whatever has moved or
/// scrolled the text or laid it out again. What is out of view is neither drawn nor pressed, and [onView] is
/// told so after the frame.
class SelectionLayer
    extends SlottedMultiChildRenderObjectWidget<SelectionSlot, RenderBox> {
  const SelectionLayer({
    super.key,
    required this.editable,
    required this.overlay,
    required this.window,
    required this.handleSize,
    required this.handleFill,
    required this.pressArea,
    required this.gap,
    required this.hasStart,
    required this.hasEnd,
    required this.toolbar,
    required this.view,
    required this.onView,
    required this.onDown,
    required this.onUp,
  });

  final RenderEditable editable;

  /// The overlay in which both this and the text stand.
  final RenderBox overlay;

  /// The window without its safe areas and without the on-screen keyboard.
  final Rect window;

  final double handleSize;
  final Color handleFill;

  /// The least press area of a handle, in both directions.
  final double pressArea;

  /// Between the selection and the toolbar.
  final double gap;

  final bool hasStart;
  final bool hasEnd;
  final Widget? toolbar;

  /// What [onView] was told last, or null to be told anew.
  final SelectionView? view;
  final ValueChanged<SelectionView> onView;

  /// A pointer goes down on the handle at the start of the selection, or on the one at its end.
  final void Function(PointerDownEvent down, {required bool isStart}) onDown;

  /// It lets go, wherever it is then.
  final ValueChanged<PointerUpEvent> onUp;

  @override
  Iterable<SelectionSlot> get slots => SelectionSlot.values;

  @override
  Widget? childForSlot(SelectionSlot slot) => switch (slot) {
    SelectionSlot.start => hasStart ? _drop : null,
    SelectionSlot.end => hasEnd ? _drop : null,
    SelectionSlot.toolbar => toolbar,
  };

  Widget get _drop => Part(
    'handle',
    child: CustomPaint(
      size: Size.square(handleSize),
      painter: _DropPainter(handleFill),
    ),
  );

  @override
  RenderSelectionLayer createRenderObject(BuildContext context) =>
      RenderSelectionLayer(this);

  @override
  void updateRenderObject(
    BuildContext context,
    RenderSelectionLayer renderObject,
  ) => renderObject.look = this;
}

/// A drop that hangs to the right of its point, which is its upper left corner.
class _DropPainter extends CustomPainter {
  const _DropPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final round = Radius.circular(size.shortestSide / 2);
    canvas.drawRRect(
      RRect.fromRectAndCorners(
        Offset.zero & size,
        topRight: round,
        bottomLeft: round,
        bottomRight: round,
      ),
      Paint()..color = color,
    );
  }

  @override
  bool shouldRepaint(_DropPainter before) => color != before.color;
}

/// One end of a selection in the window: the point below the text from which its drop hangs, and to which side.
class _End {
  const _End(this.point, {required this.isLeft, required this.isSeen});

  final Offset point;
  final bool isLeft;
  final bool isSeen;

  /// From a drop that hangs to the right of its point.
  Matrix4 get toWindow =>
      Matrix4.translationValues(point.dx, point.dy, 0)
        ..scaleByDouble(isLeft ? -1 : 1, 1, 1, 1);

  Offset middleOf(double drop) =>
      point + Offset(isLeft ? -drop / 2 : drop / 2, drop / 2);
}

class _HandleEntry extends BoxHitTestEntry {
  _HandleEntry(super.target, super.localPosition, {required this.isStart});

  final bool isStart;
}

/// Where [box] stands in [overlay], and the piece of it that nothing around it cuts off. Null when none of it can
/// be seen.
({Matrix4 toWindow, Rect seen})? placeIn(RenderBox box, RenderBox overlay) {
  var seen = Offset.zero & box.size;
  var toWindow = Matrix4.identity();
  for (RenderObject at = box; at != overlay; at = at.parent!) {
    final around = at.parent;
    if (around == null || !around.paintsChild(at)) return null;
    final step = Matrix4.identity();
    around.applyPaintTransform(at, step);
    toWindow = step.multiplied(toWindow);
    seen = MatrixUtils.transformRect(step, seen);
    if (around.describeApproximatePaintClip(at) case final clip?) {
      seen = seen.intersect(clip);
    }
  }
  seen = seen.intersect(Offset.zero & overlay.size);
  if (seen.width <= 0 || seen.height <= 0) return null;
  return (toWindow: toWindow, seen: seen);
}

class RenderSelectionLayer extends RenderBox
    with SlottedContainerRenderObjectMixin<SelectionSlot, RenderBox> {
  RenderSelectionLayer(this._look);

  SelectionLayer _look;
  set look(SelectionLayer value) {
    if (value.window != _look.window || value.handleSize != _look.handleSize) {
      markNeedsLayout();
    }
    _look = value;
    if (value.view == null) _told = null;
    markNeedsPaint();
    markNeedsSemanticsUpdate();
  }

  /// To every edge of the window.
  static final _edge = PmSpace.base.s8;

  /// How far the text is scrolled in its field, which only paints the text again.
  ViewportOffset? _scrolled;

  // What was painted last.
  _End? _start;
  _End? _end;
  Offset? _toolbarAt;
  SelectionView? _told;

  RenderBox? get _toolbar => childForSlot(SelectionSlot.toolbar);

  void _followScroll() {
    final scrolled = _look.editable.offset;
    if (scrolled == _scrolled) return;
    _scrolled?.removeListener(markNeedsPaint);
    _scrolled = scrolled..addListener(markNeedsPaint);
  }

  @override
  void detach() {
    _scrolled?.removeListener(markNeedsPaint);
    _scrolled = null;
    super.detach();
  }

  @override
  bool get sizedByParent => true;

  @override
  Size computeDryLayout(BoxConstraints constraints) => constraints.biggest;

  @override
  void performLayout() {
    final drop = BoxConstraints.tight(Size.square(_look.handleSize));
    childForSlot(SelectionSlot.start)?.layout(drop);
    childForSlot(SelectionSlot.end)?.layout(drop);
    final room = _look.window.deflate(_edge);
    _toolbar?.layout(
      BoxConstraints(
        maxWidth: math.max(0, room.width),
        maxHeight: math.max(0, room.height),
      ),
      parentUsesSize: true,
    );
  }

  /// Looks where everything stands now.
  void _place() {
    _start = _end = _toolbarAt = null;
    final view = _see();
    if (view != _told) {
      _told = view;
      SchedulerBinding.instance
        ..addPostFrameCallback((_) {
          if (attached) _look.onView(view);
        })
        ..ensureVisualUpdate();
    }
    if (view.around case final around?) {
      _toolbarAt = switch (_toolbar) {
        final toolbar? => _placeOf(toolbar.size, around),
        null => null,
      };
    }
  }

  static const SelectionView _nothing = (
    start: false,
    end: false,
    around: null,
  );

  SelectionView _see() {
    final SelectionLayer(:editable, :overlay, :handleSize) = _look;
    final selection = editable.selection;
    if (selection == null || !selection.isValid) return _nothing;

    final place = placeIn(editable, overlay);
    if (place == null) return _nothing;
    final (:toWindow, :seen) = place;

    Rect? around;
    void add(Rect piece) {
      final rect = MatrixUtils.transformRect(toWindow, piece).intersect(seen);
      if (rect.width <= 0 || rect.height <= 0) return;
      around = around?.expandToInclude(rect) ?? rect;
    }

    if (selection.isCollapsed) {
      add(editable.getLocalRectForCaret(selection.extent));
      return (start: false, end: false, around: around);
    }
    for (final box in editable.getBoxesForSelection(selection)) {
      add(box.toRect());
    }
    _End endAt(TextSelectionPoint found, {required bool isStart}) {
      final point = MatrixUtils.transformPoint(toWindow, found.point);
      return _End(
        point,
        // Outside of the selection, on whichever side the text runs there.
        isLeft: isStart != (found.direction == TextDirection.rtl),
        // Rounding must not hide one at the very edge.
        isSeen: seen.inflate(0.5).contains(point),
      );
    }

    final points = editable.getEndpointsForSelection(selection);
    final start = _start = endAt(points.first, isStart: true);
    final end = _end = endAt(points.last, isStart: false);
    // Below the text the drops hang, and the toolbar does not cover them.
    for (final one in [start, end]) {
      if (around case final Rect rect when one.isSeen) {
        around = Rect.fromLTRB(
          rect.left,
          rect.top,
          rect.right,
          math.max(rect.bottom, one.point.dy + handleSize),
        );
      }
    }
    return (start: start.isSeen, end: end.isSeen, around: around);
  }

  /// Where a [toolbar] of this size stands beside [around].
  Offset _placeOf(Size toolbar, Rect around) {
    final SelectionLayer(:window, :gap) = _look;
    PanelPlace beside(Rect trigger) => placePanel(
      trigger,
      toolbar,
      window,
      PanelSide.top,
      PanelAlign.center,
      screen: Offset.zero & size,
      gap: gap,
      edge: _edge,
    );
    final place = beside(around);
    if (place.maxHeight + precisionErrorTolerance >= toolbar.height) {
      return place.position;
    }
    // A selection that fills the window leaves no room on either side. The toolbar then lies on it, at the
    // upper edge.
    final top = window.top + _edge + toolbar.height + gap;
    return beside(
      Rect.fromLTRB(
        around.left,
        top,
        around.right,
        math.max(top, window.bottom),
      ),
    ).position;
  }

  /// Where a finger takes each handle: around its drop. Where the two would overlap they move apart, so that
  /// each keeps its size.
  (Rect?, Rect?) get _areas {
    final SelectionLayer(:handleSize, :pressArea) = _look;
    Rect? areaOf(_End? end) => end == null || !end.isSeen
        ? null
        : Rect.fromCenter(
            center: end.middleOf(handleSize),
            width: math.max(pressArea, handleSize),
            height: math.max(pressArea, handleSize),
          );
    final start = areaOf(_start);
    final end = areaOf(_end);
    if (start == null || end == null || !start.overlaps(end)) {
      return (start, end);
    }
    final way = end.center - start.center;
    double missing(double way) =>
        (start.width - way.abs()) / 2 * (way < 0 ? -1 : 1);
    final by = way.dx.abs() >= way.dy.abs()
        ? Offset(missing(way.dx), 0)
        : Offset(0, missing(way.dy));
    return (start.shift(-by), end.shift(by));
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    _followScroll();
    _place();
    for (final (slot, end) in [
      (SelectionSlot.start, _start),
      (SelectionSlot.end, _end),
    ]) {
      final drop = childForSlot(slot);
      if (drop == null || end == null || !end.isSeen) continue;
      context.canvas
        ..save()
        ..translate(offset.dx, offset.dy)
        ..transform(end.toWindow.storage);
      context.paintChild(drop, Offset.zero);
      context.canvas.restore();
    }
    if (_toolbarAt case final at?) {
      context.paintChild(_toolbar!, offset + at);
    }
  }

  @override
  bool paintsChild(RenderBox child) =>
      child == _toolbar ? _toolbarAt != null : _endOf(child)?.isSeen ?? false;

  _End? _endOf(RenderBox drop) =>
      drop == childForSlot(SelectionSlot.start) ? _start : _end;

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) {
    if (!paintsChild(child)) {
      transform.setZero();
    } else if (child == _toolbar) {
      transform.translateByDouble(_toolbarAt!.dx, _toolbarAt!.dy, 0, 1);
    } else {
      transform.multiply(_endOf(child)!.toWindow);
    }
  }

  /// A screen reader finds the buttons, and moves the ends of a selection in its own way.
  @override
  void visitChildrenForSemantics(RenderObjectVisitor visitor) {
    if (_toolbar case final toolbar? when paintsChild(toolbar)) {
      visitor(toolbar);
    }
  }

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    if (_toolbarAt case final at?) {
      final isHit = result.addWithPaintOffset(
        offset: at,
        position: position,
        hitTest: (result, position) =>
            _toolbar!.hitTest(result, position: position),
      );
      if (isHit) {
        result.add(BoxHitTestEntry(this, position));
        return true;
      }
    }
    final (start, end) = _areas;
    for (final (area, slot) in [
      (start, SelectionSlot.start),
      (end, SelectionSlot.end),
    ]) {
      if (area == null || !area.contains(position)) continue;
      if (childForSlot(slot) == null) continue;
      final isStart = slot == SelectionSlot.start;
      result.add(_HandleEntry(this, position, isStart: isStart));
      return true;
    }
    return false;
  }

  @override
  void handleEvent(PointerEvent event, BoxHitTestEntry entry) {
    if (entry is! _HandleEntry) return;
    if (event is PointerDownEvent) {
      _look.onDown(event, isStart: entry.isStart);
    } else if (event is PointerUpEvent) {
      _look.onUp(event);
    }
  }
}
