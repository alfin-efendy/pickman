/// How the parts of an Input Group stand beside each other.
library;

// GroupRow is the kit's own: pickman.dart does not export it, so no application meets the private types in
// its signatures.
// ignore_for_file: library_private_types_in_public_api

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../theme/press_reach.dart';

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
/// - the Input takes all the rest, and is never narrower than its caret: without any width, neither Tab nor a
///   screen reader would find it in its place.
///
/// Where not even the paddings and the icons fit, the row is cut off at its end. What has the focus is in sight
/// all the same: the row moves as far as that needs, at once, and stands as before when the focus has left. It
/// does the same for what a screen reader goes to. A press of a finger or a mouse on a Button never moves it,
/// neither while it is held nor behind it: a second press at the same place would come to another Button. That is
/// so for the focus that the press itself brings, and for no other.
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
    required this.caretWidth,
  }) : before = [for (final (entry, _) in before) entry],
       behind = [for (final (entry, _) in behind) entry],
       super(
         children: [
           _Spot(key: input.key, child: input),
           for (final (entry, child) in before) _spotFor(entry, child),
           for (final (entry, child) in behind) _spotFor(entry, child),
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

  /// That of the Input.
  final double caretWidth;

  static Widget _spotFor(GroupEntry entry, Widget child) =>
      entry == GroupEntry.button ? _Spot(key: child.key, child: child) : child;

  /// For a press already on its way to a Button, or brought to one beside the point that was pressed.
  static bool allowsPress(
    BuildContext context,
    Offset point, {
    bool forPress = false,
  }) {
    final row = context.findAncestorRenderObjectOfType<_RenderGroupRow>()!;
    if (row._isCut && !row._frame.contains(row.globalToLocal(point))) {
      return false;
    }
    if (forPress) {
      row._hearPress(context.findAncestorRenderObjectOfType<_RenderSpot>()!);
    }
    return true;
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

/// Something in the row that can have the focus: the Input or a Button.
class _Spot extends StatefulWidget {
  const _Spot({super.key, required this.child});

  final Widget child;

  @override
  State<_Spot> createState() => _SpotState();
}

class _SpotState extends State<_Spot> {
  /// Has the focus while anything in it does, also in a panel that opens from it.
  final _around = FocusNode(canRequestFocus: false, skipTraversal: true);

  @override
  void dispose() {
    _around.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _SpotBox(
    _around,
    child: Focus(
      focusNode: _around,
      includeSemantics: false,
      child: widget.child,
    ),
  );
}

class _SpotBox extends SingleChildRenderObjectWidget {
  const _SpotBox(this.focus, {required super.child});

  final FocusNode focus;

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderSpot(focus);
}

class _RenderSpot extends RenderProxyBox implements HearsNothing {
  _RenderSpot(this._focus);

  final FocusNode _focus;
  var _hadFocus = false;

  bool get hasFocus => _focus.hasFocus;

  _RenderGroupRow? get _row => switch (parent) {
    final _RenderGroupRow row => row,
    _ => null,
  };

  void _changeFocus() {
    if (hasFocus == _hadFocus) return;
    _hadFocus = hasFocus;
    _row?.moveFocus(this);
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _hadFocus = hasFocus;
    _focus.addListener(_changeFocus);
  }

  @override
  void detach() {
    _focus.removeListener(_changeFocus);
    super.detach();
  }

  /// Tells the row where a screen reader is, as long as something of the row is out of sight.
  @override
  void describeSemanticsConfiguration(SemanticsConfiguration config) {
    super.describeSemanticsConfiguration(config);
    final row = _row;
    if (row == null || !row._isCut) return;
    config
      // The control below has a node of its own, which would not hear of these two.
      ..isSemanticBoundary = true
      ..isMergingSemanticsOfDescendants = true
      ..onDidGainAccessibilityFocus = (() => _row?.seek(this))
      ..onDidLoseAccessibilityFocus = (() => _row?.leave(this));
  }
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
      BoxConstraints.tightFor(width: math.max(_row.caretWidth, room)),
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
    final (widthBefore, lengthBefore) = (hasSize ? size.width : null, _length);
    assert(constraints.hasBoundedWidth, 'the frame around it has a width');
    final placed = _place(constraints.maxWidth, ChildLayoutHelper.layoutChild);
    size = _sizeOf(placed, constraints);
    _placed = placed;
    final last = placed.last;
    _length = last.from + last.size.width + _row.end.padding;
    final wasCut = _isCut;
    _isCut = _length > size.width + precisionErrorTolerance;
    if (_isCut != wasCut) {
      for (final (:child, size: _, from: _) in placed) {
        child.markNeedsSemanticsUpdate();
      }
    }
    // In another room the pressed one is shown as any other.
    if (size.width != widthBefore || _length != lengthBefore) _pressed = null;
    _moved = _wantedMove();
    _arrange();
  }

  /// Where each child stands while the row has not moved.
  List<_Placed> _placed = const [];

  /// How long the row is with its paddings.
  var _length = 0.0;

  /// Whether the row is longer than its room.
  var _isCut = false;

  /// How far it has moved towards its start, to show what stands further on.
  var _moved = 0.0;

  double get _furthest => math.max(0, _length - size.width);

  void _arrange() {
    for (final (:child, size: own, :from) in _placed) {
      final start = from - _moved;
      (child.parentData! as _GroupData).offset = Offset(switch (_direction) {
        TextDirection.ltr => start,
        TextDirection.rtl => size.width - start - own.width,
      }, (size.height - own.height) / 2);
    }
  }

  /// What a screen reader has gone to, or the application has asked to see. It counts until the focus moves.
  _RenderSpot? _sought;

  /// The pointers that went down in the frame. A Button must not move away from under one.
  final _held = <int>{};

  /// The Button that got the focus from a press, until something else brings it into sight.
  _RenderSpot? _pressed;

  /// The Button taking the focus for a press in this very turn. A pointer still down at the same point is
  /// another press, and says nothing about this one.
  _RenderSpot? _asking;

  void _hearPress(_RenderSpot button) {
    _asking = button;
    // The focus moves at the end of this turn, behind the first of these two.
    scheduleMicrotask(
      () => scheduleMicrotask(() {
        if (_asking == button) _asking = null;
      }),
    );
  }

  double _wantedMove() {
    if (!_isCut) {
      _sought = null;
      return 0;
    }
    if (_held.isNotEmpty) return math.min(_moved, _furthest);
    if (_sought?.parent != this) _sought = null;
    for (final one in _placed) {
      final (:child, size: _, from: _) = one;
      if (child is! _RenderSpot) continue;
      if (_sought == null ? child.hasFocus : child == _sought) {
        if (child == _pressed) return math.min(_moved, _furthest);
        // With the focus back in the Input the Buttons are left, so the row stands as near to its rest as it
        // can.
        final isInput = child == firstChild && _sought == null;
        return _moveFor(one, from: isInput ? 0 : _moved);
      }
    }
    return 0;
  }

  /// The least move, coming [from] another one, that shows all of [one]. It then keeps as far from the edge
  /// of the frame as the outermost Button does, so that neither the round corner nor the edge cuts it or its
  /// focus line. One that has no room shows its start.
  double _moveFor(_Placed one, {required double from}) {
    final (:near, :far) = _boundsOf(one);
    final least = clampDouble(from, math.min(far - size.width, near), near);
    return clampDouble(least, 0, _furthest);
  }

  /// What has to be in sight of [one], from the start of the row.
  ({double near, double far}) _boundsOf(_Placed one) {
    final (:child, size: own, :from) = one;
    final GroupRow(:before, :start, :end, :gap) = _row;
    final beside = child == firstChild
        ? gap
        : getChildrenAsList().indexOf(child) <= before.length
        ? start.padding
        : end.padding;
    final free = clampDouble((size.width - own.width) / 2, 0, beside);
    return (near: from - free, far: from + own.width + free);
  }

  /// Moves at once and not with the next layout, so that whoever asks next where something stands gets the
  /// new place.
  void _follow() {
    if (!hasSize) return;
    final moved = _wantedMove();
    if (moved == _moved) return;
    _moved = moved;
    _arrange();
    markNeedsPaint();
    markNeedsSemanticsUpdate();
  }

  /// The focus moved while a pointer was down. Even if the row need not move, a list around it may have to.
  var _showWhenFree = false;

  /// The focus has come to [spot] or has left it.
  void moveFocus(_RenderSpot spot) {
    if (spot.hasFocus) _pressed = _asking == spot ? spot : null;
    if (!_isCut) return;
    _sought = null;
    _follow();
    _showWhenFree = _held.isNotEmpty;
    if (!_showWhenFree) _showAround();
  }

  /// Lets the lists of the application show what has the focus, where it is drawn now. With Tab they have gone to
  /// where it stood before.
  void _showAround() {
    final one = _placed.where((one) {
      final child = one.child;
      return child is _RenderSpot && child.hasFocus;
    }).firstOrNull;
    if (!_isCut || one == null || one.child == _pressed) return;
    final (:near, :far) = _boundsOf(one);
    final own = (one.child.parentData! as _GroupData).offset & one.size;
    final line = (far - near - own.width) / 2;
    // The second counts where there is no room for the focus line.
    for (final part in [own.inflate(line), own]) {
      super.showOnScreen(rect: part.intersect(Offset.zero & size));
    }
  }

  /// A screen reader has come to [spot].
  void seek(_RenderSpot spot) {
    _isLeft = false;
    if (!_isCut) return;
    _sought = spot;
    _pressed = null;
    _follow();
  }

  var _isLeft = false;

  /// It has left [spot], and in the same moment may come to another one here.
  void leave(_RenderSpot spot) {
    if (_sought != spot) return;
    _isLeft = true;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) {
        if (!_isLeft || !attached) return;
        _isLeft = false;
        _sought = null;
        _follow();
      })
      ..ensureVisualUpdate();
  }

  @override
  void showOnScreen({
    RenderObject? descendant,
    Rect? rect,
    Duration duration = Duration.zero,
    Curve curve = Curves.ease,
  }) {
    RenderObject? at = descendant;
    while (at != null && at.parent != this) {
      at = at.parent;
    }
    if (at is _RenderSpot) seek(at);
    if (_isCut && descendant != null) {
      // What the frame cuts off is not to be seen, however far a list goes.
      final Rect(:left, :top, :right, :bottom) = MatrixUtils.transformRect(
        descendant.getTransformTo(this),
        rect ?? descendant.paintBounds,
      );
      rect = Rect.fromLTRB(
        clampDouble(left, 0, size.width),
        top,
        clampDouble(right, 0, size.width),
        bottom,
      );
      descendant = this;
    }
    super.showOnScreen(
      descendant: descendant,
      rect: rect,
      duration: duration,
      curve: curve,
    );
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
  }

  @override
  void detach() {
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
    _held.clear();
    _showWhenFree = false;
    super.detach();
  }

  void _onPointer(PointerEvent event) {
    if (event is PointerDownEvent) {
      if (!hasSize || !size.contains(globalToLocal(event.position))) return;
      _held.add(event.pointer);
    } else if (event is PointerUpEvent || event is PointerCancelEvent) {
      if (!_held.remove(event.pointer) || _held.isNotEmpty) return;
      if (!_isCut) {
        _showWhenFree = false;
        return;
      }
      // Not at once: what the pointer let go of is asked only after this where it stands, and gets the focus
      // only then.
      final before = _moved;
      markNeedsLayout();
      SchedulerBinding.instance.addPostFrameCallback((_) {
        if (!attached || _held.isNotEmpty) return;
        if (_showWhenFree || _moved != before) _showAround();
        _showWhenFree = false;
      });
    }
  }

  /// The next Button on this side that is not in sight as a whole.
  _RenderSpot? _next({required bool isFurther}) {
    for (final one in isFurther ? _placed : _placed.reversed) {
      final (:child, size: _, from: _) = one;
      if (child is! _RenderSpot) continue;
      final to = _moveFor(one, from: _moved);
      if (isFurther ? to > _moved : to < _moved) return child;
    }
    return null;
  }

  /// Android passes by what is out of sight, and asks to scroll for it. An iPhone goes there and asks to see it.
  @override
  void describeSemanticsConfiguration(SemanticsConfiguration config) {
    super.describeSemanticsConfiguration(config);
    if (!_isCut) return;
    config
      ..isSemanticBoundary = true
      ..explicitChildNodes = true
      // Without it Android gets no list, and TalkBack scrolls nothing else by itself.
      ..hasImplicitScrolling = true
      ..scrollPosition = _moved
      ..scrollExtentMin = 0
      ..scrollExtentMax = _furthest;
    VoidCallback? to(_RenderSpot? spot) =>
        spot == null ? null : () => seek(spot);
    final further = to(_next(isFurther: true));
    final back = to(_next(isFurther: false));
    final (left, right) = switch (_direction) {
      TextDirection.ltr => (further, back),
      TextDirection.rtl => (back, further),
    };
    if (left != null) config.onScrollLeft = left;
    if (right != null) config.onScrollRight = right;
  }

  /// Keeps what is out of sight for a screen reader, which is told that it is hidden.
  @override
  Rect? describeSemanticsClip(RenderObject? child) => _isCut
      ? Rect.fromLTRB(-_length, 0, size.width + _length, size.height)
      : null;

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
