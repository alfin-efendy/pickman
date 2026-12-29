// Where a step strikes a part with the pointer, as AGENTS.md says under "The point that a step
// strikes".

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/use.dart';

import 'contract.dart';
import 'scene.dart';
import 'stage.dart';

/// Outwards from the middle, as shares of the way to an edge: the sides first, then the corners.
const _ways = [
  Offset(0, -1),
  Offset(0, 1),
  Offset(-1, 0),
  Offset(1, 0),
  Offset(-1, -1),
  Offset(1, -1),
  Offset(-1, 1),
  Offset(1, 1),
];

/// The middle of a place, then points further and further out, up to one point from its edge.
List<Offset> _pointsIn(Rect place) {
  final across = (place.width / 2 - 1).clamp(0.0, double.infinity);
  final down = (place.height / 2 - 1).clamp(0.0, double.infinity);
  return [
    place.center,
    for (final share in const [0.25, 0.5, 0.75, 1.0])
      for (final way in _ways)
        place.center + way.scale(share * across, share * down),
  ];
}

/// What a press at a point meets.
typedef _Met = ({
  Offset at,

  /// Whether the part or what stands inside it is there and takes a press, also under something else.
  bool isThere,

  /// Whether it gets the press first, and whether as the part itself.
  bool isFirst,
  bool isOwn,

  /// The part that lies over this one there, or that is met in its place.
  String? under,
});

/// The point at which a step strikes a part that can be seen: one of the part itself, else one of
/// what stands inside it, else one that no other part lies over, and of each the one nearest to the
/// middle. A part that no press reaches, such as a scrim that only looks, is struck beside the parts
/// that stand in it.
Offset strikeOf(Placed placed, CaseContract contract, WidgetTester tester) {
  final parts = _PartsOf(contract);
  final box = placed.element.renderObject! as RenderBox;
  final isShutOff = _isShutOff(box);
  var takesPress = false;

  _Met meet(Offset at) {
    final met = [
      for (final entry in tester.hitTestOnBinding(at).path)
        if (entry.target case final RenderObject target) target,
    ];
    final own = BoxHitTestResult();
    if (!isShutOff) box.hitTest(own, position: box.globalToLocal(at));
    final itself = [
      for (final entry in own.path)
        if (entry.target case final RenderObject target) target,
    ];
    takesPress |=
        itself.isNotEmpty &&
        (parts.around(itself.first) == placed.element ||
            itself.any(
              (target) =>
                  parts.around(target) == placed.element && _hears(target),
            ));
    final first = met.indexWhere((target) => _isIn(box, target));
    final over = first < 0 ? met : met.take(first);
    return (
      at: at,
      isThere: first >= 0 || itself.isNotEmpty,
      isFirst: first == 0,
      isOwn: first == 0 && parts.around(met.first) == placed.element,
      under: over
          .map(parts.around)
          .nonNulls
          .where((part) => !_isAround(part, placed.element))
          .map(parts.called)
          .firstOrNull,
    );
  }

  final all = _pointsIn(seenOf(placed)!).map(meet).toList();
  final reached = all.where((met) => met.isThere).toList();
  final points = reached.isEmpty ? all : reached;
  final best =
      points.where((met) => met.isOwn).firstOrNull ??
      // Where a part that takes a press is not met, nothing of it lies there: its corners are round.
      (takesPress ? const <_Met>[] : all)
          .where((met) => !met.isThere && met.under == null)
          .firstOrNull ??
      points.where((met) => met.isFirst).firstOrNull ??
      points.where((met) => met.under == null).firstOrNull;
  if (best != null) return best.at;
  if (reached.isEmpty) return all.first.at;
  throw StepFault('${nameOf(placed)} lies under ${points.first.under}');
}

/// The parts that render objects belong to.
class _PartsOf {
  _PartsOf(CaseContract contract) {
    final named = <Element, String>{};
    final names = <String>{};
    for (final placed in partsOnScreen()) {
      // What a component brought along has parts of its own, which belong to the part around it.
      final isNamed = placed.use != null || contract.hasPart(placed.part);
      if (isNamed && names.add(nameOf(placed))) {
        named[placed.element] = nameOf(placed);
      }
    }
    void visit(Element element, Element? part) {
      final inside = switch (element.widget) {
        Use() => null,
        Part() when named.containsKey(element) => element,
        _ => part,
      };
      if (element is RenderObjectElement && inside != null) {
        _around[element.renderObject] = inside;
      }
      element.debugVisitOnstageChildren((child) => visit(child, inside));
    }

    visit(WidgetsBinding.instance.rootElement!, null);
    _names = named;
  }

  late final Map<Element, String> _names;
  final _around = <RenderObject, Element>{};

  /// The nearest part around what a press meets, and none beyond another component.
  Element? around(RenderObject target) => _around[target];

  String called(Element part) => _names[part]!;
}

/// Whether it takes a press in all of its place, and not only where its child does.
bool _hears(RenderObject object) =>
    object is RenderProxyBoxWithHitTestBehavior &&
    object.behavior != HitTestBehavior.deferToChild;

/// Whether something around the part keeps every press from it.
bool _isShutOff(RenderObject object) {
  for (var at = object.parent; at != null; at = at.parent) {
    if (at is RenderIgnorePointer && at.ignoring) return true;
    if (at is RenderAbsorbPointer && at.absorbing) return true;
  }
  return false;
}

bool _isIn(RenderObject outer, RenderObject inner) {
  for (RenderObject? at = inner; at != null; at = at.parent) {
    if (at == outer) return true;
  }
  return false;
}

bool _isAround(Element outer, Element inner) {
  if (outer == inner) return true;
  var found = false;
  inner.visitAncestorElements((element) => !(found = element == outer));
  return found;
}
