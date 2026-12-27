/// Where a press arrives at a control that is drawn smaller than a finger.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// Gives [child] a press area of at least [least] by [least], in whose middle it stands. The area takes
/// no room in the layout. The [PressReach] around both brings a press beside the child to it.
class PressArea extends SingleChildRenderObjectWidget {
  const PressArea({super.key, required this.least, required super.child});

  final double least;

  @override
  RenderPressArea createRenderObject(BuildContext context) =>
      RenderPressArea(least);

  @override
  void updateRenderObject(BuildContext context, RenderPressArea renderObject) =>
      renderObject.least = least;
}

class RenderPressArea extends RenderProxyBox {
  /// Only a hit test asks for [least], so a change of it draws nothing again.
  RenderPressArea(this.least);

  double least;

  /// Every [PressReach] around it.
  final _reaches = <RenderPressReach>[];

  /// Where a press counts, in its own coordinates.
  Rect get area => Rect.fromCenter(
    center: size.center(Offset.zero),
    width: math.max(size.width, least),
    height: math.max(size.height, least),
  );

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    for (var at = parent; at != null; at = at.parent) {
      if (at is RenderPressReach) _reaches.add(at.._areas.add(this));
    }
  }

  @override
  void detach() {
    for (final reach in _reaches) {
      reach._areas.remove(this);
    }
    _reaches.clear();
    super.detach();
  }
}

/// Lets a press beside a [PressArea] arrive at its child, also where what stands around the child is
/// smaller than the area, such as a `Row` that is as low as its Switch. One stands in the theme, around
/// the whole application, so nobody who holds controls has to do anything.
///
/// The press goes to the nearest control whose area holds it, but what the application has there comes
/// first. A neighbour keeps the press unless it is known to hear nothing, as a text, a decoration, a
/// picture and a layout are. Whatever lies above the control keeps it too, such as a panel. What all of
/// the control stands on, such as a list or a card that is pressed, is its ground and leaves the tap to
/// it. Where something around the control clips what it draws, its area ends.
///
/// The control only comes in front of what is met there anyway. So a scroll, a drop and the hover of
/// everything else stay where they are.
class PressReach extends SingleChildRenderObjectWidget {
  const PressReach({super.key, required super.child});

  @override
  RenderPressReach createRenderObject(BuildContext context) =>
      RenderPressReach({
        ..._silent,
        // Flutter keeps the names of these to itself.
        for (final widget in <RenderObjectWidget>[
          const ColoredBox(color: Color(0x00000000)),
          LayoutBuilder(builder: (_, _) => const SizedBox.shrink()),
        ])
          widget.createRenderObject(context).runtimeType,
      });
}

/// What hears no press, no mouse and no drop: texts, decorations, pictures and layout. These are the
/// exact types, because one that is derived from them may hear something.
const _silent = {
  RenderParagraph,
  RenderDecoratedBox,
  RenderPhysicalModel,
  RenderPhysicalShape,
  RenderImage,
  RenderCustomPaint,
  // What changes how something looks.
  RenderOpacity,
  RenderAnimatedOpacity,
  RenderBackdropFilter,
  RenderShaderMask,
  RenderClipRect,
  RenderClipRRect,
  RenderClipRSuperellipse,
  RenderClipOval,
  RenderClipPath,
  RenderTransform,
  RenderFractionalTranslation,
  RenderRotatedBox,
  RenderFittedBox,
  RenderRepaintBoundary,
  // Layout.
  RenderPadding,
  RenderPositionedBox,
  RenderConstrainedBox,
  RenderConstrainedOverflowBox,
  RenderConstraintsTransformBox,
  RenderSizedOverflowBox,
  RenderFractionallySizedOverflowBox,
  RenderLimitedBox,
  RenderAspectRatio,
  RenderIntrinsicWidth,
  RenderIntrinsicHeight,
  RenderBaseline,
  RenderIgnoreBaseline,
  RenderAnimatedSize,
  RenderFlex,
  RenderWrap,
  RenderStack,
  RenderIndexedStack,
  RenderListBody,
  RenderTable,
  RenderCustomSingleChildLayoutBox,
  RenderCustomMultiChildLayoutBox,
  // What speaks to a screen reader only, and the theme itself.
  RenderSemanticsAnnotations,
  RenderMergeSemantics,
  RenderBlockSemantics,
  RenderExcludeSemantics,
  RenderIndexedSemantics,
  RenderPressReach,
};

class RenderPressReach extends RenderProxyBox {
  RenderPressReach(this._silent);

  /// The types of what hears nothing.
  final Set<Type> _silent;

  final _areas = <RenderPressArea>{};

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    final isBrought = _bring(result, position);
    return super.hitTest(result, position: position) || isBrought;
  }

  /// Adds the control that a press beside it at [position] is for, if there is one.
  bool _bring(BoxHitTestResult result, Offset position) {
    final near = [
      for (final area in _areas)
        if (_pointOf(area, position) case final point?) (area, point),
    ];
    if (near.isEmpty) return false;

    double far(Offset point) => (point - position).distanceSquared;
    near.sort((one, other) => far(one.$2).compareTo(far(other.$2)));
    final path = _pathAt(position);
    for (final (area, point) in near) {
      if (path.contains(area)) return false;
      if (_keeps(path, area)) continue;
      // A press on the control itself has to arrive, or it is covered, scrolled away or shut off.
      final own = _pathAt(point);
      if (!own.contains(area) || _keeps(own, area)) continue;
      return _hit(result, area, point, besides: path);
    }
    return false;
  }

  /// Presses [control] at [point], with what stands around it alone, such as a tooltip. What is in
  /// [besides] is met anyway, and a drop goes only where it lies.
  bool _hit(
    BoxHitTestResult result,
    RenderPressArea control,
    Offset point, {
    required Set<HitTestTarget> besides,
  }) {
    RenderBox outermost = control;
    for (
      var at = control.parent!;
      at != this && !besides.contains(at) && at is! RenderMetaData;
      at = at.parent!
    ) {
      if (at is RenderBox) outermost = at;
    }
    return result.addWithPaintTransform(
      transform: outermost.getTransformTo(this),
      position: point,
      hitTest: (result, position) =>
          outermost.hitTest(result, position: position),
    );
  }

  /// What a press at [position] reaches by itself, from the inside to the outside.
  Set<HitTestTarget> _pathAt(Offset position) {
    final result = BoxHitTestResult();
    super.hitTest(result, position: position);
    return {for (final entry in result.path) entry.target};
  }

  /// The point of a control that is nearest to [position], or null when [position] is not in its area
  /// or when the control cannot be seen.
  Offset? _pointOf(RenderPressArea control, Offset position) {
    if (!control.hasSize) return null;
    var box = Offset.zero & control.size;
    var area = control.area;
    // As large as its area: a press arrives by itself.
    if (box == area) return null;
    RenderObject child = control;
    while (child != this) {
      final parent = child.parent!;
      if (!parent.paintsChild(child)) return null;
      final step = Matrix4.identity();
      parent.applyPaintTransform(child, step);
      final clip = parent.describeApproximatePaintClip(child) ?? Rect.largest;
      box = MatrixUtils.transformRect(step, box).intersect(clip);
      area = MatrixUtils.transformRect(step, area).intersect(clip);
      child = parent;
    }
    final isThere = box.width > 0 && box.height > 0 && area.contains(position);
    return isThere ? _nearestIn(box, to: position) : null;
  }

  /// Whether something in [path] keeps a press from [control]. What stands around the control does not.
  bool _keeps(Set<HitTestTarget> path, RenderPressArea control) {
    // Each object around the control, with the child that leads to it.
    final inside = <RenderObject, RenderObject>{};
    for (RenderObject at = control; at != this; at = at.parent!) {
      inside[at.parent!] = at;
    }
    for (final target in path) {
      if (inside.containsKey(target)) return false;
      if (target is! RenderObject) {
        if (_hears(target)) return true;
        continue;
      }
      RenderObject other = target;
      while (!inside.containsKey(other.parent)) {
        other = other.parent!;
      }
      // A part of the control itself.
      if (other == control) continue;
      final around = other.parent!;
      final own = inside[around]!;
      if (_overlap(around, own, other) && _isAbove(around, own, other)) {
        return true;
      }
      if (!_hears(target)) continue;
      // Of a drawing that is met itself nothing is known, so a press could mean two things there.
      final isDrawing = target == path.first && !_isDetector(target);
      if (isDrawing || !_holds(around, target, control)) return true;
    }
    return false;
  }

  /// Whether [target] hears something, or may do so because nothing is known of it.
  bool _hears(HitTestTarget target) {
    if (target is TextSpan) {
      return target.recognizer != null ||
          target.onEnter != null ||
          target.onExit != null;
    }
    if (target is RenderMouseRegion &&
        target.runtimeType == RenderMouseRegion) {
      // Without these it only sets the look of the mouse, as around a text that can be selected.
      return target.onEnter != null ||
          target.onHover != null ||
          target.onExit != null;
    }
    return !_silent.contains(target.runtimeType);
  }
}

/// The point of [rect] that is nearest to another one. The edges at the right and at the bottom do not
/// belong to a box, and a transform rounds, so it keeps a little away from all four.
Offset _nearestIn(Rect rect, {required Offset to}) {
  const edge = 0.01;
  double within(double value, double low, double high) => high - low > 2 * edge
      ? value.clamp(low + edge, high - edge)
      : (low + high) / 2;
  return Offset(
    within(to.dx, rect.left, rect.right),
    within(to.dy, rect.top, rect.bottom),
  );
}

/// Whether [target] leaves a tap to a control in front of it: a detector does, and what hears only a
/// mouse or a drop.
bool _isDetector(RenderObject target) =>
    target is RenderPointerListener ||
    target is RenderMouseRegion ||
    target is RenderMetaData;

/// Whether all of [control] lies on [ground]. Both stand in [around].
bool _holds(RenderObject around, RenderObject ground, RenderPressArea control) {
  final place = _placeIn(around, ground).inflate(precisionErrorTolerance);
  return place.expandToInclude(_placeIn(around, control)) == place;
}

/// Whether two children of [parent] are layers that lie on each other, and not neighbours.
bool _overlap(RenderObject parent, RenderObject one, RenderObject other) {
  final both = _placeIn(parent, one).intersect(_placeIn(parent, other));
  return both.width > precisionErrorTolerance &&
      both.height > precisionErrorTolerance;
}

Rect _placeIn(RenderObject around, RenderObject object) =>
    MatrixUtils.transformRect(
      object.getTransformTo(around),
      object.paintBounds,
    );

/// Whether [other] is drawn after [one]. Both are children of [parent].
bool _isAbove(RenderObject parent, RenderObject one, RenderObject other) {
  final children = <RenderObject>[];
  parent.visitChildren(children.add);
  return children.indexOf(other) > children.indexOf(one);
}
