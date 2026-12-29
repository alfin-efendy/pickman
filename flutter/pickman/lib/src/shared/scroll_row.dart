/// A row of entries that scrolls sideways when it does not fit, with the focus line of its entries.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import 'entry_places.dart';

/// Shows [child], the row in which the entries of [places] stand, as wide as they are and at most as wide
/// as its parent. When they do not fit it scrolls sideways and keeps one of them in view: the entry
/// [inView], when it is another one, when it gets the focus and when the room changes.
///
/// It draws the focus line of an entry, which lies outside the row and over the neighbours, and is not cut
/// off by it.
class ScrollRow extends StatefulWidget {
  const ScrollRow({
    super.key,
    required this.places,
    required this.inView,
    required this.hasFocus,
    this.isFixed = false,
    required this.padding,
    required this.radius,
    this.reach = 0,
    required this.ringRadius,
    required this.ringWidth,
    required this.ringGap,
    required this.child,
  });

  final EntryPlaces places;

  /// The index of the entry to keep in view.
  final int? inView;

  /// Whether that entry has the focus.
  final bool hasFocus;

  /// Whether the entries share the width that there is, so that they always fit.
  final bool isFixed;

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

  /// The room and what does not fit in it, when the entry was last brought into view.
  (double, double)? _room;

  @override
  void didUpdateWidget(ScrollRow before) {
    super.didUpdateWidget(before);
    final isAnother = before.inView != widget.inView;
    if (isAnother || widget.hasFocus && !before.hasFocus) _showAfterLayout();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _showAfterLayout() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (mounted) _show();
  });

  /// It is told of every new layout, also after the user has scrolled the entry away on purpose.
  bool _measured(ScrollMetricsNotification notification) {
    final metrics = notification.metrics;
    final room = (metrics.viewportDimension, metrics.maxScrollExtent);
    if (room != _room) {
      _room = room;
      _showAfterLayout();
    }
    return true;
  }

  /// Brings the entry into view, no further than it takes. The contract gives this no movement.
  void _show() {
    final index = widget.inView;
    if (index == null || !_controller.hasClients) return;
    final frame = context.findRenderObject()! as RenderBox;
    final place = widget.places.placeOf(index, within: frame);
    if (place == null) return;
    final EdgeInsets(:left, :right) = widget.padding;
    final past = math.max(0.0, place.right + right - frame.size.width);
    final before = math.min(0.0, place.left - past - left);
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
    child: widget.isFixed
        ? Padding(padding: _padding, child: widget.child)
        : NotificationListener<ScrollMetricsNotification>(
            onNotification: _measured,
            child: ScrollConfiguration(
              behavior: ScrollConfiguration.of(context)
                  .copyWith(scrollbars: false, overscroll: false),
              child: SingleChildScrollView(
                controller: _controller,
                scrollDirection: Axis.horizontal,
                // The frame cuts off what does not fit.
                clipBehavior: Clip.none,
                padding: _padding,
                child: widget.child,
              ),
            ),
          ),
  );

  /// What scrolls hears nothing outside itself, so it is higher than the row by the [ScrollRow.reach].
  EdgeInsets get _padding =>
      widget.padding + EdgeInsets.symmetric(vertical: widget.reach);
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
    if (value.reach != _look.reach) markNeedsLayout();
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

  @override
  void performLayout() {
    final child = this.child!
      ..layout(_inside(constraints), parentUsesSize: true);
    (child.parentData! as BoxParentData).offset = Offset(0, -_look.reach);
    size = Size(child.size.width, child.size.height - _more);
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) {
    final size = child!.getDryLayout(_inside(constraints));
    return Size(size.width, size.height - _more);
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
    for (final (:index, :color) in places.rings) {
      final place = places.placeOf(index, within: this);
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
