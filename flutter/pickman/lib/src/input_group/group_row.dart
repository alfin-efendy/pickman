/// How the parts of an Input Group stand beside each other.
library;

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../theme/press_reach.dart';

/// What a child of a [GroupRow] is.
enum GroupEntry { input, button, icon, text }

/// The room of a [GroupRow] at one end, and between what stands there.
typedef GroupEnd = ({double padding, double gap});

/// Lays out an Input with what stands before it and behind it, as wide as the parent allows and in the
/// middle of the height.
///
/// Icons and Buttons take what they need. The texts together take at most half of what these, the paddings
/// and the gaps leave, the first one first, and the Input takes all the rest. Buttons that find no room get
/// narrower, the widest ones first.
class GroupRow extends MultiChildRenderObjectWidget {
  /// [before] and [behind] go outwards from the Input.
  ///
  /// The Input is built first, before what it says of itself is asked for in the others.
  GroupRow({
    super.key,
    required Widget input,
    required List<(GroupEntry, Widget)> before,
    required List<(GroupEntry, Widget)> behind,
    required this.start,
    required this.end,
    required this.gap,
  }) : before = [for (final (entry, _) in before) entry],
       behind = [for (final (entry, _) in behind) entry],
       super(
         children: [
           input,
           for (final (_, child) in before) child,
           for (final (_, child) in behind) child,
         ],
       );

  final List<GroupEntry> before;
  final List<GroupEntry> behind;
  final GroupEnd start;
  final GroupEnd end;

  /// On both sides of the Input, where something stands there.
  final double gap;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderGroupRow(this, Directionality.of(context));

  @override
  void updateRenderObject(
    BuildContext context,
    covariant _RenderGroupRow renderObject,
  ) => renderObject.update(this, Directionality.of(context));
}

class _GroupData extends ContainerBoxParentData<RenderBox> {}

/// One child with its size, and how far from the start it stands.
typedef _Placed = ({RenderBox child, Size size, double from});

class _RenderGroupRow extends RenderBox
    with
        ContainerRenderObjectMixin<RenderBox, _GroupData>,
        RenderBoxContainerDefaultsMixin<RenderBox, _GroupData>
    implements HearsNothing {
  _RenderGroupRow(this._row, this._direction);

  GroupRow _row;
  TextDirection _direction;

  void update(GroupRow row, TextDirection direction) {
    _row = row;
    _direction = direction;
    markNeedsLayout();
  }

  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _GroupData) child.parentData = _GroupData();
  }

  /// The children behind the Input with what they are.
  Iterable<(GroupEntry, RenderBox)> get _others {
    final all = getChildrenAsList();
    return [
      for (final (index, entry) in [..._row.before, ..._row.behind].indexed)
        (entry, all[index + 1]),
    ];
  }

  /// The paddings and the gaps together.
  double get _empty {
    final GroupRow(:before, :behind, :start, :end, :gap) = _row;
    double side(GroupEnd end, int count) =>
        end.padding + (count == 0 ? 0 : (count - 1) * end.gap + gap);
    return side(start, before.length) + side(end, behind.length);
  }

  /// Finds a place for each child in a row of this [width], from the start to the end.
  List<_Placed> _place(
    double width,
    Size Function(RenderBox child, BoxConstraints constraints) layout,
  ) {
    final sizes = <RenderBox, Size>{};
    void fit(RenderBox child, double room) =>
        sizes[child] = layout(child, BoxConstraints(maxWidth: room));

    var room = math.max(0.0, width - _empty);
    for (final (entry, child) in _others) {
      if (entry != GroupEntry.icon) continue;
      fit(child, room);
      room -= sizes[child]!.width;
    }

    final buttons = [
      for (final (entry, child) in _others)
        if (entry == GroupEntry.button) child,
    ];
    for (final button in buttons) {
      fit(button, room);
    }
    // The narrowest one first. Each may take an equal share of what the ones before it have left.
    final byWidth = [...buttons]
      ..sort((one, other) => sizes[one]!.width.compareTo(sizes[other]!.width));
    for (final (index, button) in byWidth.indexed) {
      final share = room / (byWidth.length - index);
      if (sizes[button]!.width > share) fit(button, share);
      room -= sizes[button]!.width;
    }

    var forTexts = room / 2;
    for (final (entry, child) in _others) {
      if (entry != GroupEntry.text) continue;
      fit(child, forTexts);
      forTexts -= sizes[child]!.width;
      room -= sizes[child]!.width;
    }

    final input = firstChild!;
    sizes[input] = layout(
      input,
      BoxConstraints.tightFor(width: math.max(0, room)),
    );

    final GroupRow(:before, :start, :end, :gap) = _row;
    final others = [for (final (_, child) in _others) child];
    final placed = <_Placed>[];
    var from = start.padding;
    void add(RenderBox child, double behindIt) {
      placed.add((child: child, size: sizes[child]!, from: from));
      from += sizes[child]!.width + behindIt;
    }

    final first = others.sublist(0, before.length).reversed.toList();
    for (final child in first) {
      add(child, child == first.last ? gap : start.gap);
    }
    final last = others.sublist(before.length);
    add(input, last.isEmpty ? 0 : gap);
    for (final child in last) {
      add(child, end.gap);
    }
    return placed;
  }

  Size _sizeOf(List<_Placed> placed, BoxConstraints constraints) =>
      constraints.constrain(
        Size(
          constraints.maxWidth,
          placed.map((one) => one.size.height).reduce(math.max),
        ),
      );

  @override
  void performLayout() {
    assert(constraints.hasBoundedWidth, 'the frame around it has a width');
    final placed = _place(constraints.maxWidth, ChildLayoutHelper.layoutChild);
    size = _sizeOf(placed, constraints);
    for (final (:child, size: own, :from) in placed) {
      (child.parentData! as _GroupData).offset = Offset(switch (_direction) {
        TextDirection.ltr => from,
        TextDirection.rtl => size.width - from - own.width,
      }, (size.height - own.height) / 2);
    }
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) => _sizeOf(
    _place(constraints.maxWidth, ChildLayoutHelper.dryLayoutChild),
    constraints,
  );

  @override
  double computeMinIntrinsicWidth(double height) => _others
      .where((other) => other.$1 != GroupEntry.text)
      .fold(
        _empty + firstChild!.getMinIntrinsicWidth(height),
        (sum, other) => sum + other.$2.getMinIntrinsicWidth(height),
      );

  @override
  double computeMaxIntrinsicWidth(double height) {
    var fixed = _empty;
    var texts = 0.0;
    for (final (entry, child) in _others) {
      final width = child.getMaxIntrinsicWidth(height);
      entry == GroupEntry.text ? texts += width : fixed += width;
    }
    // The texts get no more than the Input.
    return fixed +
        texts +
        math.max(texts, firstChild!.getMaxIntrinsicWidth(height));
  }

  double _intrinsicHeight(double width) => _place(
    width,
    ChildLayoutHelper.dryLayoutChild,
  ).map((one) => one.size.height).reduce(math.max);

  @override
  double computeMinIntrinsicHeight(double width) => _intrinsicHeight(width);

  @override
  double computeMaxIntrinsicHeight(double width) => _intrinsicHeight(width);

  /// The one of the Input, which is the first child.
  @override
  double? computeDistanceToActualBaseline(TextBaseline baseline) =>
      defaultComputeDistanceToFirstActualBaseline(baseline);

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      defaultHitTestChildren(result, position: position);

  @override
  void paint(PaintingContext context, Offset offset) =>
      defaultPaint(context, offset);
}
