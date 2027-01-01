/// How the parts of a Field stand below each other.
library;

// FieldColumn is the kit's own: pickman.dart does not export it, so no application meets the private types in
// its signatures.
// ignore_for_file: library_private_types_in_public_api

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../shared/field_scope.dart';
import '../theme/press_reach.dart';

/// In the order in which they are built and laid out: what the control says of itself holds for the others
/// in the same frame.
enum _Slot { control, label, help }

/// Lays out a label, a control and a help text below each other, as wide as the parent allows, or as the
/// widest of them where it sets no limit. A part that is not there leaves no gap.
///
/// The gap depends on what [says] tells of the control, and so does whether a screen reader gets the
/// label: not where it is the name of the control.
class FieldColumn
    extends SlottedMultiChildRenderObjectWidget<_Slot, RenderBox> {
  const FieldColumn({
    super.key,
    required this.says,
    required this.label,
    required this.control,
    required this.help,
    required this.gap,
    required this.radioGroupGap,
  });

  final FieldControl says;

  final Widget label;
  final Widget control;
  final Widget? help;

  final double gap;

  /// The gap around a Radio Group.
  final double radioGroupGap;

  @override
  Iterable<_Slot> get slots => _Slot.values;

  @override
  Widget? childForSlot(_Slot slot) => switch (slot) {
    _Slot.control => control,
    _Slot.label => label,
    _Slot.help => help,
  };

  @override
  SlottedContainerRenderObjectMixin<_Slot, RenderBox> createRenderObject(
    BuildContext context,
  ) => _RenderFieldColumn(this, Directionality.of(context));

  @override
  void updateRenderObject(
    BuildContext context,
    covariant _RenderFieldColumn renderObject,
  ) => renderObject.update(this, Directionality.of(context));
}

/// The size of each part.
typedef _Sizes = Map<_Slot, Size>;

class _RenderFieldColumn extends RenderBox
    with SlottedContainerRenderObjectMixin<_Slot, RenderBox>
    implements HearsNothing {
  _RenderFieldColumn(this._column, this._direction);

  FieldColumn _column;
  TextDirection _direction;

  void update(FieldColumn column, TextDirection direction) {
    if (attached && _column.says != column.says) {
      _column.says.removeListener(_follow);
      column.says.addListener(_follow);
    }
    _column = column;
    _direction = direction;
    markNeedsLayout();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _column.says.addListener(_follow);
  }

  @override
  void detach() {
    _column.says.removeListener(_follow);
    super.detach();
  }

  /// Whether the last layout had the gap of a Radio Group.
  var _isRadioGroup = false;

  /// The control says something else of itself.
  void _follow() {
    markNeedsSemanticsUpdate();
    if (!_column.says.isLate) return markNeedsLayout();
    // Something in the control is laid out now, and Flutter lets nothing around that be marked. Mostly this
    // is laid out too, and reads the gap behind the control. But not around a box of a fixed size: there the
    // gap follows in the next frame.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (attached && _column.says.isRadioGroup != _isRadioGroup) {
        markNeedsLayout();
      }
    });
  }

  /// From the top to the bottom.
  @override
  Iterable<RenderBox> get children => [
    ?childForSlot(_Slot.label),
    ?childForSlot(_Slot.control),
    ?childForSlot(_Slot.help),
  ];

  double get _gaps {
    final FieldColumn(:says, :gap, :radioGroupGap) = _column;
    final one = says.isRadioGroup ? radioGroupGap : gap;
    return one * (children.length - 1);
  }

  _Sizes _measure(
    BoxConstraints constraints,
    Size Function(RenderBox child, BoxConstraints constraints) layout,
  ) {
    final room = BoxConstraints(maxWidth: constraints.maxWidth);
    return {
      for (final slot in _Slot.values)
        if (childForSlot(slot) case final child?) slot: layout(child, room),
    };
  }

  Size _sizeOf(_Sizes sizes, BoxConstraints constraints) =>
      constraints.constrain(
        Size(
          constraints.hasBoundedWidth
              ? constraints.maxWidth
              : sizes.values.map((size) => size.width).reduce(math.max),
          sizes.values.fold(_gaps, (sum, size) => sum + size.height),
        ),
      );

  @override
  void performLayout() {
    final sizes = _measure(constraints, ChildLayoutHelper.layoutChild);
    _isRadioGroup = _column.says.isRadioGroup;
    size = _sizeOf(sizes, constraints);
    final gap = _gaps / math.max(1, children.length - 1);
    var y = 0.0;
    for (final child in children) {
      (child.parentData! as BoxParentData).offset = Offset(switch (_direction) {
        TextDirection.ltr => 0,
        TextDirection.rtl => size.width - child.size.width,
      }, y);
      y += child.size.height + gap;
    }
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) => _sizeOf(
    _measure(constraints, ChildLayoutHelper.dryLayoutChild),
    constraints,
  );

  double _widest(double Function(RenderBox child) width) =>
      children.map(width).reduce(math.max);

  @override
  double computeMinIntrinsicWidth(double height) =>
      _widest((child) => child.getMinIntrinsicWidth(double.infinity));

  @override
  double computeMaxIntrinsicWidth(double height) =>
      _widest((child) => child.getMaxIntrinsicWidth(double.infinity));

  @override
  double computeMinIntrinsicHeight(double width) => children.fold(
    _gaps,
    (sum, child) => sum + child.getMinIntrinsicHeight(width),
  );

  @override
  double computeMaxIntrinsicHeight(double width) => children.fold(
    _gaps,
    (sum, child) => sum + child.getMaxIntrinsicHeight(width),
  );

  /// The one of the label.
  @override
  double? computeDistanceToActualBaseline(TextBaseline baseline) =>
      children.first.getDistanceToActualBaseline(baseline);

  static Offset _placeOf(RenderBox child) =>
      (child.parentData! as BoxParentData).offset;

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      children.any(
        (child) => result.addWithPaintOffset(
          offset: _placeOf(child),
          position: position,
          hitTest: (result, position) =>
              child.hitTest(result, position: position),
        ),
      );

  @override
  void paint(PaintingContext context, Offset offset) {
    for (final child in children) {
      context.paintChild(child, offset + _placeOf(child));
    }
  }

  @override
  void visitChildrenForSemantics(RenderObjectVisitor visitor) {
    for (final child in children) {
      final isSaid =
          child == childForSlot(_Slot.label) && _column.says.takesLabel;
      if (!isSaid) visitor(child);
    }
  }
}
