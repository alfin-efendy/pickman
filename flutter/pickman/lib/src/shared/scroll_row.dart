/// A row of entries that scrolls sideways when it does not fit, with the focus line of its entries.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import 'entry_places.dart';
import 'group_focus.dart';

/// Shows [child], the row in which the entries of [places] stand, as wide as they are and at most as wide
/// as its parent. When they do not fit it scrolls sideways and keeps one of them in view: the entry
/// [inView], with each new turn of it and when the room changes.
///
/// While they [share] the room, [child] is a row in which each of them is an [Expanded]. All are then
/// equally wide, as wide as the room lets them be and never narrower than the widest of them needs.
///
/// It draws the focus line of an entry, which lies outside the row and over the neighbours, and is not cut
/// off by it.
class ScrollRow extends StatefulWidget {
  const ScrollRow({
    super.key,
    required this.places,
    required this.inView,
    this.share = false,
    required this.padding,
    required this.radius,
    this.reach = 0,
    required this.ringRadius,
    required this.ringWidth,
    required this.ringGap,
    required this.child,
  });

  final EntryPlaces places;

  /// The entry to keep in view.
  final InView? inView;

  /// Whether the entries share the width that there is.
  final bool share;

  /// Around the entries. It scrolls with them.
  final EdgeInsets padding;

  /// Of the corners at which it cuts off what does not fit.
  final double radius;

  /// How far above and below the row a press still reaches an entry.
  final double reach;

  /// Of the corners of an entry.
  final double ringRadius;
  final double ringWidth;

  /// Between the edge of an entry and its focus line.
  final double ringGap;

  final Widget child;

  @override
  State<ScrollRow> createState() => _ScrollRowState();
}

class _ScrollRowState extends State<ScrollRow> {
  final _controller = ScrollController();

  /// A deliberate scroll wins over later changes of available room until a new request.
  var _manual = false;

  bool _scrolled(UserScrollNotification notification) {
    if (notification.depth == 0 &&
        notification.direction != ScrollDirection.idle) {
      _manual = true;
    }
    return false;
  }

  @override
  void didUpdateWidget(ScrollRow before) {
    super.didUpdateWidget(before);
    if (before.inView != widget.inView) _manual = false;
    // Reordering can move the entry without changing the scroll metrics.
    if (!_manual) _showAfterLayout();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _showAfterLayout() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (mounted && !_manual) _show();
  });

  bool _measured(ScrollMetricsNotification notification) {
    if (notification.depth == 0 && !_manual) _showAfterLayout();
    return true;
  }

  /// Brings the entry into view, no further than it takes. The contract gives this no movement.
  void _show() {
    final entry = widget.inView?.id;
    if (entry == null || !_controller.hasClients) return;
    final frame = context.findRenderObject()! as RenderBox;
    final place = widget.places.placeOf(entry, within: frame);
    if (place == null) return;
    // Give up the padding before cutting either side of an entry that fits exactly.
    final spare = frame.size.width - place.width;
    final padding = widget.padding;
    final scale = spare >= 0 && spare < padding.horizontal
        ? spare / padding.horizontal
        : 1.0;
    final past = math.max(
      0.0,
      place.right + padding.right * scale - frame.size.width,
    );
    final before = math.min(0.0, place.left - past - padding.left * scale);
    final position = _controller.position;
    final way = switch (position.axisDirection) {
      AxisDirection.left => -(past + before),
      _ => past + before,
    };
    final to = (position.pixels + way).clamp(
      position.minScrollExtent,
      position.maxScrollExtent,
    );
    if (to != position.pixels) position.jumpTo(to);
  }

  @override
  Widget build(BuildContext context) => _Frame(
    look: widget,
    scroll: _controller,
    child: NotificationListener<ScrollMetricsNotification>(
      onNotification: _measured,
      child: NotificationListener<UserScrollNotification>(
        onNotification: _scrolled,
        child: ScrollConfiguration(
          behavior: ScrollConfiguration.of(context)
              .copyWith(scrollbars: false, overscroll: false),
          child: SingleChildScrollView(
            controller: _controller,
            scrollDirection: Axis.horizontal,
            // The frame cuts off what does not fit.
            clipBehavior: Clip.none,
            padding: _padding,
            child: widget.share
                ? _Shared(child: IntrinsicWidth(child: widget.child))
                : widget.child,
          ),
        ),
      ),
    ),
  );

  /// What scrolls hears nothing outside itself, so it is higher than the row by the [ScrollRow.reach].
  EdgeInsets get _padding =>
      widget.padding + EdgeInsets.symmetric(vertical: widget.reach);
}

/// Makes a row that scrolls at least as wide as the room in which it does. What scrolls is not told how wide
/// that is, so the frame tells it.
class _Shared extends SingleChildRenderObjectWidget {
  const _Shared({required super.child});

  @override
  _RenderShared createRenderObject(BuildContext context) => _RenderShared();
}

class _RenderShared extends RenderProxyBox {
  _RenderFrame? _frame;

  double _room = 0;
  set room(double value) {
    if (value == _room) return;
    _room = value;
    markNeedsLayout();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    var around = parent;
    while (around is! _RenderFrame) {
      around = around!.parent;
    }
    _frame = around.._shared = this;
    _room = around._room;
  }

  @override
  void detach() {
    if (_frame?._shared == this) _frame!._shared = null;
    _frame = null;
    super.detach();
  }

  BoxConstraints _inside(BoxConstraints constraints) =>
      constraints.copyWith(minWidth: constraints.constrainWidth(_room));

  @override
  void performLayout() {
    child!.layout(_inside(constraints), parentUsesSize: true);
    size = child!.size;
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) =>
      child!.getDryLayout(_inside(constraints));
}

class _Frame extends SingleChildRenderObjectWidget {
  const _Frame({
    required this.look,
    required this.scroll,
    required super.child,
  });

  final ScrollRow look;
  final ScrollController scroll;

  @override
  _RenderFrame createRenderObject(BuildContext context) =>
      _RenderFrame(look, scroll);

  @override
  void updateRenderObject(BuildContext context, _RenderFrame renderObject) =>
      renderObject.look = look;
}

class _RenderFrame extends RenderShiftedBox {
  _RenderFrame(this._look, this._scroll) : super(null);

  final ScrollController _scroll;

  ScrollRow _look;
  set look(ScrollRow value) {
    if (value.places != _look.places && attached) {
      _look.places.removeListener(markNeedsPaint);
      value.places.addListener(markNeedsPaint);
    }
    if (value.reach != _look.reach || value.padding != _look.padding) {
      markNeedsLayout();
    }
    _look = value;
    markNeedsPaint();
  }

  final _cut = LayerHandle<ClipRRectLayer>();

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _look.places.addListener(markNeedsPaint);
    _scroll.addListener(markNeedsPaint);
  }

  @override
  void detach() {
    _look.places.removeListener(markNeedsPaint);
    _scroll.removeListener(markNeedsPaint);
    super.detach();
  }

  @override
  void dispose() {
    _cut.layer = null;
    super.dispose();
  }

  /// What the reach adds above and below.
  double get _more => 2 * _look.reach;

  BoxConstraints _inside(BoxConstraints constraints) => constraints.copyWith(
    minHeight: constraints.minHeight + _more,
    maxHeight: constraints.maxHeight + _more,
  );

  /// The row while its entries share the room, and how much there is for them.
  _RenderShared? _shared;
  double _room = 0;

  /// A row whose entries share the room takes all of it.
  double _widthOf(Size row, BoxConstraints constraints) =>
      _shared != null && constraints.hasBoundedWidth
      ? constraints.maxWidth
      : row.width;

  @override
  void performLayout() {
    _room = constraints.hasBoundedWidth
        ? math.max(0, constraints.maxWidth - _look.padding.horizontal)
        : 0;
    if (_shared case final shared? when shared._room != _room) {
      invokeLayoutCallback((_) => shared.room = _room);
    }
    final child = this.child!
      ..layout(_inside(constraints), parentUsesSize: true);
    (child.parentData! as BoxParentData).offset = Offset(0, -_look.reach);
    size = Size(_widthOf(child.size, constraints), child.size.height - _more);
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) {
    final size = child!.getDryLayout(_inside(constraints));
    return Size(_widthOf(size, constraints), size.height - _more);
  }

  @override
  double computeMinIntrinsicHeight(double width) =>
      super.computeMinIntrinsicHeight(width) - _more;

  @override
  double computeMaxIntrinsicHeight(double width) =>
      super.computeMaxIntrinsicHeight(width) - _more;

  /// It hears nothing itself.
  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) =>
      size.contains(position) && hitTestChildren(result, position: position);

  /// Whether some of the row does not fit.
  bool get _isCut =>
      _scroll.hasClients &&
      _scroll.position.hasContentDimensions &&
      _scroll.position.maxScrollExtent > precisionErrorTolerance;

  @override
  void paint(PaintingContext context, Offset offset) {
    final isCut = _isCut;
    if (isCut) {
      _cut.layer = context.pushClipRRect(
        needsCompositing,
        offset,
        Offset.zero & size,
        RRect.fromRectAndRadius(
          Offset.zero & size,
          Radius.circular(_look.radius),
        ),
        super.paint,
        oldLayer: _cut.layer,
      );
    } else {
      _cut.layer = null;
      super.paint(context, offset);
    }

    final ScrollRow(:places, :ringRadius, :ringWidth, :ringGap) = _look;
    final outside = ringGap + ringWidth;
    // The line follows its entry out of the row no further than it lies outside of it.
    final seen = (Offset.zero & size).inflate(outside);
    for (final (:id, :color) in places.rings) {
      final place = places.placeOf(id, within: this);
      if (place == null || !place.overlaps(Offset.zero & size)) continue;
      final canvas = context.canvas;
      if (isCut) {
        canvas
          ..save()
          ..clipRect(seen.shift(offset));
      }
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          place.shift(offset),
          Radius.circular(ringRadius),
        ).inflate(ringGap + ringWidth / 2),
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = ringWidth,
      );
      if (isCut) canvas.restore();
    }
  }

  /// Only sideways: a press above and below still reaches an entry.
  @override
  Rect? describeApproximatePaintClip(RenderObject child) => _isCut
      ? Rect.fromLTRB(0, -_look.reach, size.width, size.height + _look.reach)
      : null;
}
