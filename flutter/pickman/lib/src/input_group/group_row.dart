/// How the parts of an Input Group stand beside each other.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// What a child of a [GroupRow] is.
enum GroupEntry { input, button, icon, text }

/// The room of a [GroupRow] at one end, and between what stands there.
typedef GroupEnd = ({double padding, double gap});

/// Lays out an Input with what stands before it and behind it, as wide as the parent allows and in the
/// middle of the height.
///
/// The icons, the paddings and the gaps take what they need. Of the room that they leave:
///
/// - the Buttons take what they need, and together at most two thirds. When that is too little they get
///   narrower, the widest ones first, but none narrower than its paddings, icons and ellipsis;
/// - the texts together take at most half of what is left then, the first one first;
/// - the Input takes all the rest.
///
/// Where not even the paddings and the icons fit, the row is cut off at its end.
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
    required this.radius,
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

  /// That of the frame, at which a row that is too long is cut off.
  final double radius;

  /// For a press already on its way to a Button, or brought to one beside the point that was pressed.
  static bool allowsPress(BuildContext context, Offset point) {
    final row = context.findAncestorRenderObjectOfType<_RenderGroupRow>()!;
    return !row._isCut || row._frame.contains(row.globalToLocal(point));
  }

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
        RenderBoxContainerDefaultsMixin<RenderBox, _GroupData> {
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

  /// How much of the room the Buttons have at most, so that the Input can be used beside them.
  static const _shareOfButtons = 2 / 3;

  /// The width that no Button may exceed, so that together they have this [room]. One that cannot get as
  /// narrow is wider all the same. When all of them need more than the [room], this is 0.
  static double _limitOf(
    List<({double least, double most})> buttons,
    double room,
  ) {
    var limit = 0.0;
    var used = buttons.fold(0.0, (sum, one) => sum + one.least);
    if (used >= room) return limit;
    final steps = [
      for (final (:least, :most) in buttons) ...[least, most],
    ]..sort();
    for (final step in steps) {
      // Between two steps, the same ones get wider with the limit.
      final growing = buttons.where(
        (one) => one.least <= limit && limit < one.most,
      );
      final next = used + growing.length * (step - limit);
      if (next >= room) return limit + (room - used) / growing.length;
      (limit, used) = (step, next);
    }
    return limit;
  }

  /// Finds a place for each child in a row of this [width], from the start to the end.
  List<_Placed> _place(
    double width,
    Size Function(RenderBox child, BoxConstraints constraints) layout,
  ) {
    final sizes = <RenderBox, Size>{};
    void fit(RenderBox child, double room) =>
        sizes[child] = layout(child, BoxConstraints(maxWidth: room));

    var room = width - _empty;
    for (final (entry, child) in _others) {
      if (entry != GroupEntry.icon) continue;
      fit(child, double.infinity);
      room -= sizes[child]!.width;
    }
    room = math.max(0, room);

    final buttons = [
      for (final (entry, child) in _others)
        if (entry == GroupEntry.button) child,
    ];
    var needed = 0.0;
    for (final button in buttons) {
      // Measure it whole: even when the room is zero the Button keeps its least width.
      fit(button, double.infinity);
      needed += sizes[button]!.width;
    }
    final forButtons = room * _shareOfButtons;
    if (needed > forButtons) {
      final widths = [
        for (final button in buttons)
          (
            least: button.getMinIntrinsicWidth(double.infinity),
            most: sizes[button]!.width,
          ),
      ];
      final limit = _limitOf(widths, forButtons);
      for (final (index, button) in buttons.indexed) {
        final (:least, :most) = widths[index];
        if (most > limit) fit(button, math.max(least, limit));
      }
    }
    for (final button in buttons) {
      room -= sizes[button]!.width;
    }
    room = math.max(0, room);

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
    final last = placed.last;
    _isCut = last.from + last.size.width > size.width + precisionErrorTolerance;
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
    var buttons = 0.0;
    var texts = 0.0;
    for (final (entry, child) in _others) {
      final width = child.getMaxIntrinsicWidth(height);
      switch (entry) {
        case GroupEntry.text:
          texts += width;
        case GroupEntry.button:
          buttons += width;
        case GroupEntry.icon || GroupEntry.input:
          fixed += width;
      }
    }
    // The texts get no more than the Input, and both of them no less than their share beside the Buttons.
    final rest =
        texts + math.max(texts, firstChild!.getMaxIntrinsicWidth(height));
    return fixed +
        buttons +
        math.max(rest, buttons / _shareOfButtons - buttons);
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

  RRect get _frame => RRect.fromRectAndRadius(
    Offset.zero & size,
    Radius.circular(_row.radius),
  ).scaleRadii();

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) {
    // Where the frame cuts the row off, let neither the Button nor the ground behind it take the press.
    if (_isCut && !_frame.contains(position)) return true;
    return defaultHitTestChildren(result, position: position);
  }

  /// Whether the row is longer than its room.
  var _isCut = false;

  final _clip = LayerHandle<ClipRRectLayer>();

  @override
  void dispose() {
    _clip.layer = null;
    super.dispose();
  }

  @override
  Rect? describeApproximatePaintClip(RenderObject child) =>
      _isCut ? Offset.zero & size : null;

  @override
  void paint(PaintingContext context, Offset offset) {
    if (!_isCut) {
      _clip.layer = null;
      return defaultPaint(context, offset);
    }
    final frame = Offset.zero & size;
    _clip.layer = context.pushClipRRect(
      needsCompositing,
      offset,
      frame,
      _frame,
      defaultPaint,
      oldLayer: _clip.layer,
    );
  }
}
