import 'dart:math' as math;

import 'package:flutter/foundation.dart' show clampDouble;
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../theme/moving.dart';
import '../theme/theme.dart';
import 'look.dart';

/// Shows [child] and lets it give way to the next one: as soon as [id] is another, the old content leaves
/// upwards, the new one enters from below, and the width follows. With [fades], each fades with its movement.
/// What changes in it without another [id] moves nothing. At most two contents are there: the newest one, and
/// the one before it while it leaves.
///
/// Both moving contents are cut off at its sides, and [room] above and below it. A screen reader gets both,
/// so whoever uses it says what there is to say and hides this from it.
class Exchange extends StatefulWidget {
  const Exchange({
    super.key,
    required this.id,
    required this.leave,
    required this.enter,
    required this.width,
    this.fades,
    this.room = 0,
    required this.child,
  });

  final Object id;

  /// The way of the old content and of the new one, up and down.
  final LookMotion leave;
  final LookMotion enter;

  final LookMotion width;

  /// The opacity of the old content and of the new one, or null where the contract names none. Under reduced
  /// motion the old one is gone at once where its movement jumps then.
  final ({LookMotion leave, LookMotion enter})? fades;

  final double room;
  final Widget child;

  @override
  State<Exchange> createState() => _ExchangeState();
}

class _ExchangeState extends State<Exchange> with TickerProviderStateMixin {
  late final _leaving = MovingValue(this, widget.leave.to!, MovingKind.place)
    ..addListener(_left);
  late final _entering = MovingValue(this, widget.enter.to!, MovingKind.place);
  late final _width = MovingValue(this, 0, MovingKind.place);
  late final _fadingOut = MovingValue(
    this,
    1,
    widget.fades?.leave.reduced == LookReduced.jump
        ? MovingKind.place
        : MovingKind.look,
  )..addListener(_left);
  late final _fadingIn = MovingValue(this, 1, MovingKind.look);

  /// How many contents there have been. Each keeps its element while it leaves.
  var _count = 0;

  /// The content before this one, while it leaves.
  Widget? _old;

  @override
  void didUpdateWidget(Exchange before) {
    super.didUpdateWidget(before);
    if (before.id == widget.id) return;
    _count++;
    final fades = widget.fades;
    if (_leaving.reduced && fades == null) return;
    // It leaves from where it is, also when it was still on its way.
    if (fades != null) {
      _fadingOut
        ..jump(_seen(_fadingIn.value))
        ..to(fades.leave.to!, fades.leave.transition!);
      _fadingIn
        ..jump(fades.enter.from!)
        ..to(fades.enter.to!, fades.enter.transition!);
    }
    _leaving
      ..jump(_entering.value)
      ..to(widget.leave.to!, widget.leave.transition!);
    _entering
      ..jump(widget.enter.from!)
      ..to(widget.enter.to!, widget.enter.transition!);
    // Only now: what is set above tells [_left] of the end that the last one had come to. Under reduced motion
    // it may be gone already.
    _old = _leaving.isMoving || _fadingOut.isMoving ? before.child : null;
  }

  void _left() {
    if (_old != null &&
        !_leaving.isMoving &&
        !_fadingOut.isMoving &&
        _leaving.value == widget.leave.to) {
      setState(() => _old = null);
    }
  }

  @override
  void dispose() {
    _leaving.dispose();
    _entering.dispose();
    _width.dispose();
    _fadingOut.dispose();
    _fadingIn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = PmTheme.of(context).reduced;
    final staysToFade =
        _fadingOut.isMoving && _fadingOut.kind == MovingKind.look;
    if (reduced && !_leaving.reduced && !staysToFade) _old = null;
    for (final value in [_leaving, _entering, _width, _fadingOut]) {
      value.reduced = reduced;
    }
    return _ExchangeBox(
      count: _count,
      leaving: _leaving,
      entering: _entering,
      width: _width,
      motion: widget.width,
      room: widget.room,
      direction: Directionality.of(context),
      children: [
        _Fading(key: ValueKey(_count), opacity: _fadingIn, child: widget.child),
        if (_old case final old?)
          _Fading(key: ValueKey(_count - 1), opacity: _fadingOut, child: old),
      ],
    );
  }
}

/// A spring goes a little further than its end, and no opacity does.
double _seen(double opacity) => clampDouble(opacity, 0, 1);

/// One of the two contents. It keeps its element when it changes from the new one to the old one.
class _Fading extends StatelessWidget {
  const _Fading({super.key, required this.opacity, required this.child});

  final MovingValue opacity;
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: opacity,
    builder: (context, child) =>
        Opacity(opacity: _seen(opacity.value), child: child),
    child: child,
  );
}

class _ExchangeBox extends MultiChildRenderObjectWidget {
  const _ExchangeBox({
    required this.count,
    required this.leaving,
    required this.entering,
    required this.width,
    required this.motion,
    required this.room,
    required this.direction,
    required super.children,
  });

  final int count;
  final MovingValue leaving;
  final MovingValue entering;
  final MovingValue width;
  final LookMotion motion;
  final double room;
  final TextDirection direction;

  @override
  _RenderExchange createRenderObject(BuildContext context) =>
      _RenderExchange(this);

  @override
  void updateRenderObject(BuildContext context, _RenderExchange renderObject) =>
      renderObject.look = this;
}

class _ExchangeData extends ContainerBoxParentData<RenderBox> {}

/// The first child is the content now, and the second one the old one.
class _RenderExchange extends RenderBox
    with
        ContainerRenderObjectMixin<RenderBox, _ExchangeData>,
        RenderBoxContainerDefaultsMixin<RenderBox, _ExchangeData> {
  _RenderExchange(this._look);

  _ExchangeBox _look;
  set look(_ExchangeBox value) {
    _look = value;
    markNeedsLayout();
  }

  /// The content that was laid out last.
  int? _count;

  /// While it is laid out, it knows of the new width already.
  var _isMeasuring = false;

  final _cut = LayerHandle<ClipRectLayer>();

  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _ExchangeData) child.parentData = _ExchangeData();
  }

  void _widened() {
    if (!_isMeasuring) markNeedsLayout();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _look.leaving.addListener(markNeedsPaint);
    _look.entering.addListener(markNeedsPaint);
    _look.width.addListener(_widened);
  }

  @override
  void detach() {
    _look.leaving.removeListener(markNeedsPaint);
    _look.entering.removeListener(markNeedsPaint);
    _look.width.removeListener(_widened);
    super.detach();
  }

  @override
  void dispose() {
    _cut.layer = null;
    super.dispose();
  }

  @override
  void performLayout() {
    final inside = constraints.loosen();
    final content = firstChild!..layout(inside, parentUsesSize: true);
    final old = childAfter(content)?..layout(inside, parentUsesSize: true);

    final MovingValue width = _look.width;
    final isNext = _count != null && _count != _look.count;
    _isMeasuring = true;
    if (isNext || width.isMoving) {
      width.to(content.size.width, _look.motion.transition!);
    } else {
      width.jump(content.size.width);
    }
    _isMeasuring = false;
    _count = _look.count;

    size = constraints.constrain(
      Size(math.max(0, width.value), content.size.height),
    );
    for (final child in [content, ?old]) {
      (child.parentData! as _ExchangeData).offset = Offset(
        switch (_look.direction) {
          TextDirection.ltr => 0,
          TextDirection.rtl => size.width - child.size.width,
        },
        (size.height - child.size.height) / 2,
      );
    }
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) =>
      constraints.constrain(firstChild!.getDryLayout(constraints.loosen()));

  @override
  double computeMinIntrinsicWidth(double height) =>
      firstChild!.getMinIntrinsicWidth(height);

  @override
  double computeMaxIntrinsicWidth(double height) =>
      firstChild!.getMaxIntrinsicWidth(height);

  @override
  double computeMinIntrinsicHeight(double width) =>
      firstChild!.getMinIntrinsicHeight(width);

  @override
  double computeMaxIntrinsicHeight(double width) =>
      firstChild!.getMaxIntrinsicHeight(width);

  @override
  double? computeDistanceToActualBaseline(TextBaseline baseline) =>
      defaultComputeDistanceToFirstActualBaseline(baseline);

  /// How far a content is from its place.
  double _wayOf(RenderObject child) =>
      (child == firstChild ? _look.entering : _look.leaving).value;

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) {
    super.applyPaintTransform(child, transform);
    transform.translateByDouble(0, _wayOf(child), 0, 1);
  }

  bool get _isMoving =>
      childCount > 1 || _look.entering.isMoving || _look.width.isMoving;

  Rect get _seen =>
      Rect.fromLTRB(0, -_look.room, size.width, size.height + _look.room);

  @override
  void paint(PaintingContext context, Offset offset) {
    if (_isMoving) {
      _cut.layer = context.pushClipRect(
        needsCompositing,
        offset,
        _seen,
        _paintContents,
        oldLayer: _cut.layer,
      );
    } else {
      _cut.layer = null;
      _paintContents(context, offset);
    }
  }

  void _paintContents(PaintingContext context, Offset offset) {
    for (final child in [?childAfter(firstChild!), firstChild!]) {
      final place = (child.parentData! as _ExchangeData).offset;
      context.paintChild(child, offset + place + Offset(0, _wayOf(child)));
    }
  }

  @override
  Rect? describeApproximatePaintClip(RenderObject child) =>
      _isMoving ? _seen : null;
}
