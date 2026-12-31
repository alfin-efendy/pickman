/// Where the handles and the toolbar of a text field stand, above everything on the page.
library;

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../tokens/tokens.dart';
import 'part.dart';
import 'selection_places.dart';

/// What stands in a [SelectionLayer].
enum SelectionSlot { start, end, toolbar }

/// What can be seen of a selection: each of its ends, and [around], which the toolbar keeps clear of. That is
/// null when all of it is out of view. Where nothing is selected, it is the place of the caret. An end is not to be
/// seen either while the toolbar lies on its handle.
typedef SelectionView = ({bool start, bool end, Rect? around});

/// Draws the handles at the ends of what is selected in [editable], and [toolbar] beside it. It fills the whole
/// window, and hears a press only on these.
///
/// It looks where the text is while it paints. So they stand right in the same frame, whatever has moved or
/// scrolled the text or laid it out again. Only what a `CompositedTransformFollower` moves is known when the frame
/// is done, so there they follow in the next one. What is out of view is neither drawn nor pressed, and [onView]
/// is told so after the frame.
class SelectionLayer
    extends SlottedMultiChildRenderObjectWidget<SelectionSlot, RenderBox> {
  const SelectionLayer({
    super.key,
    required this.editable,
    required this.overlay,
    required this.insets,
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
    required this.onFollow,
  });

  final RenderEditable editable;

  /// The overlay in which both this and the text stand.
  final RenderBox overlay;

  /// The safe areas and the on-screen keyboard at the edges of the window.
  final EdgeInsets insets;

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

  /// A pointer goes down in the press area of a handle.
  final void Function(PointerDownEvent down, HandleEntry at) onDown;

  /// It moves, lets go or is cancelled, wherever it is then.
  final void Function(PointerEvent event, HandleEntry at) onFollow;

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
typedef _End = ({Offset point, bool isLeft, bool isSeen});

/// From a drop that hangs to the right of its point.
Matrix4 _toWindow(_End end) =>
    Matrix4.translationValues(end.point.dx, end.point.dy, 0)
      ..scaleByDouble(end.isLeft ? -1 : 1, 1, 1, 1);

/// What can be seen of the selection and of the caret, before anything stands there.
typedef _Sight = ({_End? start, _End? end, Rect? around});

/// A press in the area of a handle.
class HandleEntry extends BoxHitTestEntry {
  HandleEntry(
    this.layer,
    Offset localPosition, {
    required this.isStart,
    required this.isOnDrop,
  }) : super(layer, localPosition);

  final RenderSelectionLayer layer;

  /// Whether the handle is the one at the start of the selection.
  final bool isStart;

  /// Whether it went down on what one sees of the handle. The rest of the area lies over other things.
  final bool isOnDrop;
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
    if (value.insets != _look.insets || value.handleSize != _look.handleSize) {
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
  _Sight _sight = _nothing;
  SelectionPlaces _places = _noPlaces;
  SelectionView? _told;

  static const _Sight _nothing = (start: null, end: null, around: null);
  static const SelectionPlaces _noPlaces = (
    toolbar: null,
    areas: (start: null, end: null),
  );

  RenderBox? get _toolbar => childForSlot(SelectionSlot.toolbar);

  /// The window without its safe areas and without the keyboard.
  Rect get _window => _look.insets.deflateRect(Offset.zero & size);

  void _followScroll() {
    final scrolled = _look.editable.offset;
    if (scrolled == _scrolled) return;
    _scrolled?.removeListener(markNeedsPaint);
    _scrolled = scrolled..addListener(markNeedsPaint);
  }

  var _looksAgain = false;

  /// Looks again after each frame, and asks for none, for the sake of what only then is where it is seen.
  void _lookAgain() {
    if (_looksAgain) return;
    _looksAgain = true;
    SchedulerBinding.instance.addPostFrameCallback((_) {
      _looksAgain = false;
      if (!attached) return;
      if (_see() != _sight) markNeedsPaint();
      _lookAgain();
    });
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _lookAgain();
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
    final room = _window.deflate(_edge);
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
    final SelectionLayer(:pressArea, :gap) = _look;
    _sight = _see();
    _places = SelectionRoom(
      start: _dropAt(_sight.start),
      end: _dropAt(_sight.end),
      area: pressArea,
      window: _window,
      screen: Offset.zero & size,
    ).placesFor(_toolbar?.size, _sight.around, gap: gap, edge: _edge);
    final view = (
      start: _places.areas.start != null,
      end: _places.areas.end != null,
      around: _sight.around,
    );
    if (view == _told) return;
    _told = view;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) {
        if (attached) _look.onView(view);
      })
      ..ensureVisualUpdate();
  }

  /// Where the drop at an end of the selection hangs, or null when that end is not to be seen.
  Rect? _dropAt(_End? end) {
    if (end == null || !end.isSeen) return null;
    final size = _look.handleSize;
    return end.point - Offset(end.isLeft ? size : 0, 0) & Size.square(size);
  }

  _Sight _see() {
    final SelectionLayer(:editable, :overlay) = _look;
    final selection = editable.selection;
    if (selection == null || !selection.isValid) return _nothing;
    final place = placeIn(editable, overlay);
    if (place == null) return _nothing;
    final (:toWindow, :seen) = place;

    Rect? around;
    void add(Rect piece) {
      final rect = MatrixUtils.transformRect(toWindow, piece);
      final cut = rect.intersect(seen);
      // The end of a line has no width, and a caret in a new one neither. They count where they stand.
      final isThere = rect.width > 0
          ? cut.width > 0
          : seen.left <= rect.left && rect.left <= seen.right;
      if (!isThere || cut.height <= 0) return;
      around = around?.expandToInclude(cut) ?? cut;
    }

    if (selection.isCollapsed) {
      add(editable.getLocalRectForCaret(selection.extent));
      return (start: null, end: null, around: around);
    }
    for (final box in editable.getBoxesForSelection(selection)) {
      add(box.toRect());
    }
    _End endAt(TextSelectionPoint found, {required bool isStart}) {
      final point = MatrixUtils.transformPoint(toWindow, found.point);
      return (
        point: point,
        // Outside of the selection, on whichever side the text runs there.
        isLeft: isStart != (found.direction == TextDirection.rtl),
        // Rounding must not hide one at the very edge.
        isSeen: seen.inflate(0.5).contains(point),
      );
    }

    final points = editable.getEndpointsForSelection(selection);
    final start = endAt(points.first, isStart: true);
    final end = endAt(points.last, isStart: false);
    // Below the text the drops hang, and the toolbar does not cover them.
    for (final drop in [?_dropAt(start), ?_dropAt(end)]) {
      if (around case final Rect rect) {
        around = Rect.fromLTRB(
          rect.left,
          rect.top,
          rect.right,
          math.max(rect.bottom, drop.bottom),
        );
      }
    }
    return (start: start, end: end, around: around);
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    _followScroll();
    _place();
    for (final slot in [SelectionSlot.start, SelectionSlot.end]) {
      final drop = childForSlot(slot);
      if (drop == null || !paintsChild(drop)) continue;
      context.canvas
        ..save()
        ..translate(offset.dx, offset.dy)
        ..transform(_toWindow(_endOf(drop)!).storage);
      context.paintChild(drop, Offset.zero);
      context.canvas.restore();
    }
    if (_places.toolbar case final at?) {
      context.paintChild(_toolbar!, offset + at);
    }
  }

  @override
  bool paintsChild(RenderBox child) {
    final SelectionPlaces(:toolbar, :areas) = _places;
    if (child == _toolbar) return toolbar != null;
    final isStart = child == childForSlot(SelectionSlot.start);
    return (isStart ? areas.start : areas.end) != null;
  }

  _End? _endOf(RenderBox drop) =>
      drop == childForSlot(SelectionSlot.start) ? _sight.start : _sight.end;

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) {
    if (!paintsChild(child)) {
      transform.setZero();
    } else if (child == _toolbar) {
      final Offset(:dx, :dy) = _places.toolbar!;
      transform.translateByDouble(dx, dy, 0, 1);
    } else {
      transform.multiply(_toWindow(_endOf(child)!));
    }
  }

  /// A screen reader finds the buttons, and moves the ends of a selection in its own way.
  @override
  void visitChildrenForSemantics(RenderObjectVisitor visitor) {
    if (_toolbar case final toolbar? when paintsChild(toolbar)) {
      visitor(toolbar);
    }
  }

  /// Where in the window a finger rests that what lies below has too. It may look there in each frame whether it is
  /// still what the finger is on, so the layer is not there at this very point.
  Offset? restsAt;

  var _isAside = false;

  /// Does this as if nothing of the layer were there, also for what looks where a press ends.
  void stepAside(VoidCallback act) {
    _isAside = true;
    try {
      act();
    } finally {
      _isAside = false;
    }
  }

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    if (_isAside) return false;
    if (restsAt case final at?
        when (localToGlobal(position) - at).distance < 1) {
      return false;
    }
    final SelectionPlaces(:toolbar, :areas) = _places;
    if (toolbar != null) {
      final isHit = result.addWithPaintOffset(
        offset: toolbar,
        position: position,
        hitTest: (result, position) =>
            _toolbar!.hitTest(result, position: position),
      );
      if (isHit) {
        result.add(BoxHitTestEntry(this, position));
        return true;
      }
    }
    double? far(Rect? area, SelectionSlot slot, _End? end) =>
        area == null || !area.contains(position) || childForSlot(slot) == null
        ? null
        : (_dropAt(end)!.center - position).distance;
    final start = far(areas.start, SelectionSlot.start, _sight.start);
    final end = far(areas.end, SelectionSlot.end, _sight.end);
    if (start == null && end == null) return false;
    final isStart = end == null || start != null && start < end;
    final drop = _dropAt(isStart ? _sight.start : _sight.end)!;
    result.add(
      HandleEntry(
        this,
        position,
        isStart: isStart,
        isOnDrop: drop.contains(position),
      ),
    );
    return true;
  }

  @override
  void handleEvent(PointerEvent event, BoxHitTestEntry entry) {
    if (entry is! HandleEntry) return;
    if (event is PointerDownEvent) {
      _look.onDown(event, entry);
    } else {
      _look.onFollow(event, entry);
    }
  }
}
