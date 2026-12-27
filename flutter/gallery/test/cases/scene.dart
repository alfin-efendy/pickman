// What stands on the screen, by the names that a case uses: parts, where they are, and the focus.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/use.dart';

/// A part on the screen, with the name of the component in the fixture that it belongs to.
typedef Placed = ({String? use, String part, Element element});

/// The name of a part as a case writes it, such as `row/large` or `field.control`.
String nameOf(Placed placed) =>
    placed.use == null ? placed.part : '${placed.use}.${placed.part}';

/// Every part that is not off stage, from the outside to the inside and in the order of the widgets.
List<Placed> partsOnScreen() {
  final parts = <Placed>[];
  void visit(Element element, String? use) {
    final widget = element.widget;
    final inside = widget is Use ? widget.name : use;
    if (widget is Part) {
      parts.add((use: inside, part: widget.name, element: element));
    }
    element.debugVisitOnstageChildren((child) => visit(child, inside));
  }

  visit(WidgetsBinding.instance.rootElement!, null);
  return parts;
}

/// The part of this name. When a component brings others of the kit along, their parts may have the
/// same name; the outermost and first one counts.
Placed? partCalled(String name) {
  for (final placed in partsOnScreen()) {
    if (nameOf(placed) == name && placed.element.renderObject is RenderBox) {
      return placed;
    }
  }
  return null;
}

/// Where a part is in the window, whether it can be seen there or not.
Rect rectOf(Placed placed) {
  final box = placed.element.renderObject! as RenderBox;
  return MatrixUtils.transformRect(
    box.getTransformTo(null),
    Offset.zero & box.size,
  );
}

/// The piece of a part that can be seen, or null when there is none: it has no size or no opacity,
/// is cut off, or lies outside the window.
Rect? seenOf(Placed placed) {
  final box = placed.element.renderObject! as RenderBox;
  // An opacity may stand inside the part, around all that it draws.
  for (RenderObject? inside = box; inside != null;) {
    if (_hides(inside)) return null;
    inside = inside is RenderObjectWithChildMixin ? inside.child : null;
  }
  var rect = Offset.zero & box.size;
  RenderObject child = box;
  for (var parent = box.parent; parent != null; parent = parent.parent) {
    if (_hides(parent)) return null;
    if (parent is RenderView) {
      rect = rect.intersect(Offset.zero & parent.size);
      break;
    }
    final transform = Matrix4.identity();
    parent.applyPaintTransform(child, transform);
    rect = MatrixUtils.transformRect(transform, rect);
    final clip = parent.describeApproximatePaintClip(child);
    if (clip != null) rect = rect.intersect(clip);
    if (!_hasArea(rect)) return null;
    child = parent;
  }
  return _hasArea(rect) ? rect : null;
}

/// Two rectangles that do not meet give one with a side below zero.
bool _hasArea(Rect rect) => rect.width > 0 && rect.height > 0;

bool _hides(RenderObject object) => switch (object) {
  RenderOpacity(:final opacity) => opacity == 0,
  RenderAnimatedOpacity(:final opacity) => opacity.value == 0,
  _ => false,
};

/// Whether the text at a part goes from right to left.
bool isRightToLeft(Placed placed) =>
    Directionality.maybeOf(placed.element) == TextDirection.rtl;

/// The node with the keyboard focus, unless it belongs to the page around the component.
FocusNode? get focused => switch (FocusManager.instance.primaryFocus) {
  final node? when _isOurs(node) => node,
  _ => null,
};

/// Whether a node stands for something in the component or its fixture. A scope stands for nothing,
/// and what the page has around the component is not looked at.
bool _isOurs(FocusNode node) {
  final at = node.context;
  if (node is FocusScopeNode || at is! Element) return false;
  Element? component;
  void find(Element element) {
    if (component != null) return;
    if (element.widget is Mounted) {
      component = element;
    } else {
      element.visitChildren(find);
    }
  }

  find(WidgetsBinding.instance.rootElement!);
  return component == null || !_isIn(at, component!);
}

/// The node that has the focus when this part has it: the outermost one inside the part, or the one
/// that stands around the part and around no other of its kind.
FocusNode? focusOf(Placed placed) {
  final all = [
    for (final node in FocusManager.instance.rootScope.descendants)
      if (node.canRequestFocus && _isOurs(node)) node,
  ]..sort((one, other) => _depth(one).compareTo(_depth(other)));
  final inside = all.where(
    (node) => _isIn(placed.element, node.context! as Element),
  );
  // One that Tab leaves out, such as a radio that is not chosen, can still have the focus.
  final own =
      inside.where((node) => !node.skipTraversal).firstOrNull ??
      inside.firstOrNull;
  if (own != null) return own;
  final around = all
      .where((node) => _isIn(node.context! as Element, placed.element))
      .lastOrNull;
  if (around == null) return null;
  final kind = placed.part.split('/').first;
  final others = partsOnScreen().where(
    (other) =>
        other.use == placed.use &&
        other.part != placed.part &&
        other.part.split('/').first == kind &&
        _isIn(around.context! as Element, other.element),
  );
  return others.isEmpty ? around : null;
}

/// What has the focus, by the name of its part, or null when nothing in the component or its fixture
/// has it.
String? focusedPart() {
  final node = focused;
  if (node == null) return null;
  final parts = partsOnScreen();
  for (final placed in parts) {
    if (focusOf(placed) == node) return nameOf(placed);
  }
  final at = node.context! as Element;
  final around = parts.where((placed) => _isIn(placed.element, at)).lastOrNull;
  if (around != null) return 'something inside ${nameOf(around)}';
  return at.findAncestorWidgetOfExactType<Mounted>() == null
      ? null
      : 'something that is no part';
}

int _depth(FocusNode node) => (node.context! as Element).depth;

bool _isIn(Element outer, Element inner) {
  if (outer == inner) return true;
  var found = false;
  inner.visitAncestorElements((element) {
    found = element == outer;
    return !found;
  });
  return found;
}
