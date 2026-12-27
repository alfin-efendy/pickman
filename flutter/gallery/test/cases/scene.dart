// What stands on the screen, by the names that a case uses: parts, where they are, and the focus.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/use.dart';

import 'contract.dart';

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
  if (_isFadedOut(box)) return null;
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

/// Whether opacities of 0 inside the object hide all that it draws. What draws nothing anyway, such as
/// a mere press area, counts as seen.
bool _isFadedOut(RenderObject object) {
  if (!_holdsHiding(object)) return false;
  final canvas = TestRecordingCanvas();
  _Painting(canvas).paintChild(object, Offset.zero);
  return !canvas.invocations.any(
    (call) => '${call.invocation.memberName}'.startsWith('Symbol("draw'),
  );
}

/// Paints on a canvas of its own and leaves the screen as it is. These two would keep the offset that
/// they are painted at, and a panel that follows the first would move with it.
class _Painting extends TestRecordingPaintingContext {
  _Painting(super.canvas);

  @override
  void paintChild(RenderObject child, Offset offset) =>
      child is RenderLeaderLayer || child is RenderShaderMask
      ? child.visitChildren((inside) => paintChild(inside, offset))
      : super.paintChild(child, offset);
}

bool _holdsHiding(RenderObject object) {
  if (_hides(object)) return true;
  var found = false;
  object.visitChildren((child) => found = found || _holdsHiding(child));
  return found;
}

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
///
/// What else stands in the part has a focus of its own: another component of the fixture, and a part
/// that the contract names. A component that the part brought along is not named there, so its focus
/// is the one of the part. One between two parts, inside the outer and around the inner, belongs to the
/// outer when it stands around every part in there, and to the inner otherwise.
FocusNode? focusOf(Placed placed, CaseContract contract) {
  final all = [
    for (final node in FocusManager.instance.rootScope.descendants)
      if (node.canRequestFocus && _isOurs(node)) node,
  ]..sort((one, other) => _depth(one).compareTo(_depth(other)));
  final parts = partsOnScreen();
  final named = _namedIn(contract, parts);
  final use = _useAround(placed.element);
  final inside = all.where((node) => _isIn(placed.element, _at(node)));
  final nested = _partsInside(placed.element, named);
  final own = inside.where(
    (node) =>
        _useAround(_at(node)) == use &&
        !nested.any((part) => _isIn(part, _at(node))) &&
        (_standsAroundAll(node, nested) ||
            !nested.any((part) => _isIn(_at(node), part))),
  );
  // One that Tab leaves out, such as a radio that is not chosen, can still have the focus.
  final first =
      own.where((node) => !node.skipTraversal).firstOrNull ?? own.firstOrNull;
  if (first != null) return first;
  final around = all
      .where((node) => _isIn(_at(node), placed.element))
      .lastOrNull;
  if (around == null || _useAround(_at(around)) != use) return null;
  // The part may stand in another one, and then this may be the focus of that one.
  final outer = named
      .where((part) => _isIn(part, _at(around)) && _useAround(part) == use)
      .lastOrNull;
  if (outer != null && _standsAroundAll(around, _partsInside(outer, named))) {
    return null;
  }
  final kind = placed.part.split('/').first;
  final others = parts.where(
    (other) =>
        other.use == placed.use &&
        other.part != placed.part &&
        other.part.split('/').first == kind &&
        _isIn(_at(around), other.element),
  );
  return others.isEmpty ? around : null;
}

/// Those of the parts that are the ones that the contract names. A component that was brought along
/// may use the same names, further in.
List<Element> _namedIn(CaseContract contract, List<Placed> parts) {
  final names = <String>{};
  return [
    for (final (:use, :part, :element) in parts)
      if (use == null && contract.hasPart(part) && names.add(part)) element,
  ];
}

List<Element> _partsInside(Element outer, List<Element> parts) => [
  for (final part in parts)
    if (part != outer && _isIn(outer, part)) part,
];

bool _standsAroundAll(FocusNode node, List<Element> parts) =>
    parts.every((part) => _isIn(_at(node), part));

/// The component of the fixture that something belongs to, or null for the one under test.
Element? _useAround(Element element) =>
    element.getElementForInheritedWidgetOfExactType<Use>();

/// What has the focus, by the name of its part, or null when nothing in the component or its fixture
/// has it.
String? focusedPart(CaseContract contract) {
  final node = focused;
  if (node == null) return null;
  final parts = partsOnScreen();
  for (final placed in parts) {
    if (focusOf(placed, contract) == node) return nameOf(placed);
  }
  final around = parts
      .where((placed) => _isIn(placed.element, _at(node)))
      .lastOrNull;
  return around == null
      ? 'something that is no part'
      : 'something inside ${nameOf(around)}';
}

Element _at(FocusNode node) => node.context! as Element;

int _depth(FocusNode node) => _at(node).depth;

bool _isIn(Element outer, Element inner) {
  if (outer == inner) return true;
  var found = false;
  inner.visitAncestorElements((element) {
    found = element == outer;
    return !found;
  });
  return found;
}
