/// Where a press arrives at a control that is drawn smaller than a finger.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// Hears a press on [child] in an area of at least [least] by [least], in whose middle the child
/// stands. The area takes no room in the layout. Where it reaches out of a parent that is smaller, a
/// [PressReach] around both brings the press in.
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

  // What stands inside is asked at the point of the child that is nearest to the press.
  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) =>
      area.contains(position) &&
      super.hitTest(
        result,
        position: _nearestIn(Offset.zero & size, to: position),
      );
}

/// Lets a press arrive at every [PressArea] inside, although what stands between is smaller than the
/// area, such as a `Row` that is as low as its Switch. One stands in the theme, around the whole
/// application, so nobody who holds controls has to do anything.
///
/// The press goes to the nearest control whose area holds it, unless it meets something else first:
/// what hears a press of its own beside the control, or whatever stands above it, such as a panel.
/// Where something around the control clips what it draws, its area ends too.
class PressReach extends SingleChildRenderObjectWidget {
  const PressReach({super.key, required super.child});

  @override
  RenderPressReach createRenderObject(BuildContext context) =>
      RenderPressReach();
}

class RenderPressReach extends RenderProxyBox {
  final _areas = <RenderPressArea>{};

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    final near = [
      for (final area in _areas)
        if (_pointOf(area, position) case final point?) (area, point),
    ];
    if (near.isEmpty) return super.hitTest(result, position: position);

    double far(Offset point) => (point - position).distanceSquared;
    near.sort((one, other) => far(one.$2).compareTo(far(other.$2)));
    final path = _pathAt(position);
    for (final (area, point) in near) {
      if (path.contains(area)) break;
      // A press on the control itself has to arrive, or it is covered, scrolled away or shut off.
      if (!_keeps(path, area) && _pathAt(point).contains(area)) {
        return super.hitTest(result, position: point);
      }
    }
    return super.hitTest(result, position: position);
  }

  /// What a press at [position] reaches by itself, from the inside to the outside.
  List<HitTestTarget> _pathAt(Offset position) {
    final result = BoxHitTestResult();
    super.hitTest(result, position: position);
    return [for (final entry in result.path) entry.target];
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

  /// Whether what stands in [path] keeps a press from [control]: it stands above the control, or
  /// beside it and hears the press itself.
  bool _keeps(List<HitTestTarget> path, RenderPressArea control) {
    // Each object around the control, with the child that leads to it.
    final inside = <RenderObject, RenderObject>{};
    for (RenderObject at = control; at != this; at = at.parent!) {
      inside[at.parent!] = at;
    }
    var isLink = false;
    for (final target in path) {
      if (target is TextSpan) isLink = target.recognizer != null;
      if (target is! RenderObject) continue;
      // From here on, everything stands around the control.
      if (inside.containsKey(target)) return false;
      final hears =
          isLink ||
          target is RenderPointerListener && target.onPointerDown != null;
      isLink = false;
      RenderObject other = target;
      while (!inside.containsKey(other.parent)) {
        other = other.parent!;
      }
      final around = other.parent!;
      final own = inside[around]!;
      if (_overlap(around, own, other) ? _isAbove(around, own, other) : hears) {
        return true;
      }
    }
    return false;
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

/// Whether two children of [parent] are layers that lie on each other, and not neighbours.
bool _overlap(RenderObject parent, RenderObject one, RenderObject other) {
  Rect place(RenderObject child) => MatrixUtils.transformRect(
    child.getTransformTo(parent),
    child.paintBounds,
  );
  final both = place(one).intersect(place(other));
  return both.width > precisionErrorTolerance &&
      both.height > precisionErrorTolerance;
}

/// Whether [other] is drawn after [one]. Both are children of [parent].
bool _isAbove(RenderObject parent, RenderObject one, RenderObject other) {
  final children = <RenderObject>[];
  parent.visitChildren(children.add);
  return children.indexOf(other) > children.indexOf(one);
}
