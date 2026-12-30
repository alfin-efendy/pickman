// A finger needs room (R21): every press area is at least 48 by 48, and no two of them overlap.
//
// What counts is where a press arrives, and not what is drawn or announced. So the controls come from
// the tree for screen readers, and their areas from trying the page at one point after another.

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/theme/press_reach.dart';
import 'package:pickman_gallery/pages.dart';
import 'package:pickman_gallery/tiles.dart';

import '../cases/access.dart';
import '../cases/contract.dart';
import 'alone.dart';

const _least = 48.0;

/// Less than this is rounding.
const _rounding = 0.05;

/// The roles of what is pressed, as the contracts call them.
const _pressed = {
  'button',
  'link',
  'switch',
  'checkbox',
  'radio',
  'tab',
  'textbox',
  'combobox',
  'option',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
};

/// What of [example] a finger can hardly press, before its steps and after them. An empty list says
/// that every control has its room.
///
/// A control is what a screen reader can press, and what is announced with a role that is pressed. A
/// text that only leads to its control, such as a Label, is none, and leaves its press out of the
/// semantics.
Future<List<String>> smallPressesOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
}) async {
  final semantics = tester.ensureSemantics();
  try {
    return await faultsOf(
      tester,
      example,
      (alone) async {
        await alone.growToFit();
        final controls = _controlsOn(tester);
        return [
          for (final control in controls) ?control.fault,
          for (final (index, one) in controls.indexed)
            for (final other in controls.skip(index + 1))
              if (one.overlaps(other))
                'the press areas of ${one.name} and ${other.name} overlap',
        ];
      },
      contract: contract,
      // A part that is held down may be smaller for as long.
      letGo: true,
    );
  } finally {
    semantics.dispose();
  }
}

/// Every control on the page, each with what hears its press.
List<_Control> _controlsOn(WidgetTester tester) {
  final view = tester.binding.renderViews.single;
  final controls = <SemanticsNode, _Control>{};
  final listeners = <RenderPointerListener>[];
  // Those of them that belong to a detector.
  final ofDetectors = <RenderPointerListener>{};
  // Those of a detector that takes a tap from what lies under it.
  final tapped = <RenderPointerListener>{};
  final watches = <RenderPressWatch>[];
  void visit(Element element) {
    if (element is RenderObjectElement) {
      final object = element.renderObject;
      if (object is RenderPressWatch) watches.add(object);
      if (_nodeOf(object) case final node? when !controls.containsKey(node)) {
        final control = _Control(view, Access(node), object, watches);
        if (control.isOne) controls[node] = control;
      }
      if (object is RenderPointerListener &&
          object.onPointerDown != null &&
          _layerOf(object) != null) {
        final detector = _detectorOf(element);
        if (detector == null) {
          listeners.add(object);
        } else if (!_onlyDrags(detector)) {
          listeners.add(object);
          ofDetectors.add(object);
          if (!_leavesTaps(detector)) tapped.add(object);
        }
      }
    }
    element.debugVisitOnstageChildren(visit);
  }

  visit(tester.binding.rootElement!);

  _Control? controlAround(RenderObject? object) {
    for (var at = object; at != null; at = at.parent) {
      if (controls[_nodeOf(at)] case final control?) return control;
    }
    return null;
  }

  for (final listener in listeners) {
    controlAround(listener)?.listeners.add(listener);
  }
  // The press of a control may be heard by something of its own that has no role: inside it, or around
  // it as with a text field and its padding.
  for (final control in controls.values.toList()) {
    if (control.listeners.isNotEmpty) continue;
    for (final inside in controls.values.toList()) {
      if (!inside.hasRole && controlAround(inside.object.parent) == control) {
        control.listeners.addAll(inside.listeners);
        controls.remove(inside.access.node);
      }
    }
    if (control.listeners.isNotEmpty) continue;
    RenderObject? at = control.object;
    while (at != null && !listeners.contains(at)) {
      at = at.parent;
    }
    if (at == null) continue;
    final around = controlAround(at);
    if (around == null) {
      control.listeners.add(at as RenderPointerListener);
    } else if (!around.hasRole) {
      control.listeners.addAll(around.listeners);
      controls.remove(around.access.node);
    }
  }
  // Beside a detector, a plain Listener only watches the finger, as for the pressed look.
  for (final control in controls.values) {
    if (control.listeners.any(ofDetectors.contains)) {
      control.listeners.retainWhere(ofDetectors.contains);
    }
  }
  // What takes no press now, such as a radio that is chosen already, may hear none.
  controls.removeWhere(
    (_, control) => control.listeners.isEmpty && !control.isPressable,
  );

  final all = controls.values.toList();
  for (final control in all) {
    control.standAmong(all, tapped);
  }
  return all;
}

SemanticsNode? _nodeOf(RenderObject object) => switch (object.debugSemantics) {
  final node? when node.attached && !node.isMergedIntoParent => node,
  _ => null,
};

/// The detector that a listener belongs to, or null when it stands for itself.
Element? _detectorOf(Element listener) {
  Element? at = _parentOf(listener);
  // The only widget that a detector puts between itself and its listener.
  if ('${at?.widget.runtimeType}' == '_GestureSemantics') at = _parentOf(at!);
  return at?.widget is RawGestureDetector ? at : null;
}

/// Whether a detector hears a drag and no press, or belongs to something that scrolls. The latter
/// has a detector without any gesture as long as all of it is in view.
bool _onlyDrags(Element detector) {
  if ((detector.widget as RawGestureDetector).gestures.isEmpty) {
    return _isOfScrollable(detector);
  }
  return _hearsOnly(detector, _isDrag);
}

/// Whether a detector leaves a tap to what lies under it, because it hears none itself.
bool _leavesTaps(Element detector) => _hearsOnly(
  detector,
  (gesture) =>
      _isDrag(gesture) ||
      gesture is LongPressGestureRecognizer ||
      gesture is DoubleTapGestureRecognizer,
);

bool _isDrag(GestureRecognizer gesture) =>
    gesture is DragGestureRecognizer || gesture is ScaleGestureRecognizer;

bool _hearsOnly(
  Element detector,
  bool Function(GestureRecognizer gesture) isMeant,
) => (detector.widget as RawGestureDetector).gestures.values.every((factory) {
  final recognizer = factory.constructor();
  final isOne = isMeant(recognizer);
  recognizer.dispose();
  return isOne;
});

Element? _parentOf(Element element) {
  Element? parent;
  element.visitAncestorElements((one) {
    parent = one;
    return false;
  });
  return parent;
}

/// Whether a detector is the one that a Scrollable builds. A Listener for the wheel stands between it
/// and what a Scrollable puts around both.
bool _isOfScrollable(Element detector) {
  final wheel = _parentOf(detector);
  final around = wheel == null ? null : _parentOf(wheel);
  return '${around?.widget.runtimeType}' == '_ScrollableScope';
}

class _Control {
  _Control(this.view, this.access, this.object, this.watches);

  final RenderView view;
  final Access access;
  final RenderObject object;

  /// Every watch on the page.
  final List<RenderPressWatch> watches;

  /// What hears a press on it.
  final Set<RenderPointerListener> listeners = {};

  /// Every other control of the page.
  late final List<_Control> _others;

  /// Every detector of the page that takes a tap, also one that belongs to no control.
  late final Set<RenderPointerListener> _tapped;

  /// The largest piece of the page around it that holds no other control.
  late final RenderBox _alone;

  /// What a control of the kit says of its press area, which reaches out of all that stands around it.
  late final RenderPressArea? _area = () {
    for (RenderObject? at = listeners.first; at != null; at = at.parent) {
      if (at is RenderPressArea) return at;
      if (_others.any((other) => other.object == at)) return null;
    }
    return null;
  }();

  /// The entry of the overlay that it stands in: the page itself, or a panel above it.
  late final RenderObject? _layer = _layerOf(listeners.first);

  /// The piece of the window that shows it. What scrolls may hide the rest of it.
  late final Rect _shown = () {
    var shown = Offset.zero & view.size;
    for (var at = listeners.first.parent; at != null; at = at.parent) {
      if (at is RenderBox && at is RenderAbstractViewport) {
        shown = shown.intersect(_placeOf(at));
      }
    }
    return shown;
  }();

  /// A point where a press on it arrives, as near to its middle as there is one.
  late final Offset? _middle = () {
    if (listeners.isEmpty) return null;
    final place = listeners
        .map(_placeOf)
        .reduce((one, other) => one.expandToInclude(other));
    if (_gets(place.center)) return place.center;
    double far(Offset point) => (point - place.center).distanceSquared;
    final points = [
      for (var x = place.left; x < place.right; x += 4)
        for (var y = place.top; y < place.bottom; y += 4) Offset(x, y),
    ]..sort((one, other) => far(one).compareTo(far(other)));
    return points.where(_gets).firstOrNull;
  }();

  /// Where a press would arrive if nothing else could be pressed.
  late final Rect _wanted = _extent(_wants);

  bool get hasRole => access.roles.any(_pressed.contains);

  /// Whether a screen reader can press it.
  late final bool isPressable = () {
    final data = access.node.getSemanticsData();
    return data.hasAction(SemanticsAction.tap) ||
        data.hasAction(SemanticsAction.longPress);
  }();

  /// Whether it is a control at all. One that is disabled takes no press.
  bool get isOne => (hasRole || isPressable) && access.read('disabled') != true;

  String get name => access.text.isNotEmpty
      ? '"${access.text}"'
      : access.roles.isNotEmpty
      ? 'a ${access.roles.first} without a name'
      : 'something without a name';

  /// In what its press area falls short, or null.
  String? get fault {
    if (_middle == null) return '$name cannot be pressed with a finger';
    final area = _extent(_gets);
    if (area.width >= _least - _rounding && area.height >= _least - _rounding) {
      return null;
    }
    return 'the press area of $name is ${_number(area.width)} by '
        '${_number(area.height)}, not 48 by 48';
  }

  /// Whether one press can mean both. A panel lies above the page and hides what stands there. What
  /// has no role and holds the whole other one is the ground that this stands on, such as a scrim,
  /// unless it takes the presses of the other one.
  bool overlaps(_Control other) {
    if (_middle == null || other._middle == null) return false;
    if (_layer != other._layer) return false;
    final isUnder = !hasRole && _holds(_wanted, other._wanted);
    final isOn = !other.hasRole && _holds(other._wanted, _wanted);
    if (isUnder || isOn) {
      return isUnder && _covers(other) || isOn && other._covers(this);
    }
    final both = [
      _shown,
      other._shown,
      other._wanted,
    ].fold(_wanted, (one, next) => one.intersect(next));
    return both.width > _rounding &&
        both.height > _rounding &&
        _wants(both.center) &&
        other._wants(both.center);
  }

  /// Whether it takes a press on the middle of [other].
  bool _covers(_Control other) {
    final middle = other._middle!;
    if (!other._shown.contains(middle)) return false;
    final result = _hitAt(middle);
    return _takes(result) && !other._takes(result);
  }

  /// What a press at this point of the page meets. An open panel that closes with a press outside keeps one
  /// beside a small control from this meanwhile. That says nothing of the size of the control, so here each
  /// watch leaves it to it.
  HitTestResult _hitAt(Offset point) {
    final kept = [for (final watch in watches) (watch, watch.leaves)];
    for (final watch in watches) {
      watch.leaves = (_) => true;
    }
    final result = HitTestResult();
    view.hitTest(result, position: point);
    for (final (watch, leaves) in kept) {
      watch.leaves = leaves;
    }
    return result;
  }

  /// Finds out what around it is its own, once every control has its listeners.
  void standAmong(List<_Control> all, Set<RenderPointerListener> tapped) {
    _tapped = tapped;
    _others = [
      for (final other in all)
        if (other != this) other,
    ];
    if (listeners.isEmpty) return;
    // Of several listeners, one that holds another stands for both.
    RenderBox alone = listeners.first;
    for (final listener in listeners) {
      if (_isIn(listener, alone)) alone = listener;
    }
    bool isShared(RenderObject object) => _others.any(
      (other) => other.listeners.any((listener) => _isIn(object, listener)),
    );
    for (
      var next = alone.parent;
      next is RenderBox &&
          next is! RenderAbstractViewport &&
          !_isOverlay(next) &&
          !isShared(next);
      next = next.parent
    ) {
      alone = next;
    }
    _alone = alone;
  }

  /// Whether a press at this point would reach it if it stood alone.
  bool _wants(Offset point) {
    if (_area case final control?) {
      return control.area.contains(control.globalToLocal(point));
    }
    final result = BoxHitTestResult();
    _alone.hitTest(result, position: _alone.globalToLocal(point));
    return _hears(result);
  }

  /// Whether a press at this point reaches it, or misses it for a reason that is no fault of its size:
  /// it has to be scrolled to, a panel covers it, or another control takes the press.
  bool _gets(Offset point) {
    if (!_wants(point)) return false;
    if (!_shown.contains(point)) return true;
    final result = _hitAt(point);
    if (_takes(result)) return true;
    final reached = {for (final entry in result.path) entry.target};
    final isCovered = reached.any(
      (target) =>
          target is RenderObject &&
          _isOverlay(target.parent) &&
          target != _layer,
    );
    return isCovered ||
        _others.any((other) => other.listeners.any(reached.contains));
  }

  bool _hears(HitTestResult result) =>
      result.path.any((entry) => listeners.contains(entry.target));

  /// Whether a press is its own: Flutter gives a tap to the first detector that hears it.
  bool _takes(HitTestResult result) {
    for (final HitTestEntry(:target) in result.path) {
      if (listeners.contains(target)) return true;
      if (_tapped.contains(target)) return false;
    }
    return false;
  }

  /// How far it goes from its middle to each of the four sides, as long as a point [counts].
  Rect _extent(bool Function(Offset point) counts) {
    final from = _middle!;
    double way(Offset direction) {
      var inside = 0.0;
      while (counts(from + direction * (inside + 1))) {
        inside++;
      }
      var outside = inside + 1;
      while (outside - inside > _rounding / 4) {
        final half = (inside + outside) / 2;
        if (counts(from + direction * half)) {
          inside = half;
        } else {
          outside = half;
        }
      }
      return inside;
    }

    return Rect.fromLTRB(
      from.dx - way(const Offset(-1, 0)),
      from.dy - way(const Offset(0, -1)),
      from.dx + way(const Offset(1, 0)),
      from.dy + way(const Offset(0, 1)),
    );
  }
}

/// Whether this holds the entries of an overlay: the page, and what stands above it.
bool _isOverlay(RenderObject? object) =>
    '${object.runtimeType}' == '_RenderTheater';

/// The entry that this stands in, or null when it stands around them all.
RenderObject? _layerOf(RenderObject object) {
  RenderObject? at = object;
  while (at != null && !_isOverlay(at.parent)) {
    at = at.parent;
  }
  return at;
}

bool _isIn(RenderObject outer, RenderObject inner) {
  for (RenderObject? at = inner; at != null; at = at.parent) {
    if (at == outer) return true;
  }
  return false;
}

bool _holds(Rect outer, Rect inner) {
  final room = outer.inflate(_rounding);
  return room.expandToInclude(inner) == room;
}

/// Where it stands in the window.
Rect _placeOf(RenderBox box) =>
    MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);

String _number(double value) => number((value * 10).round() / 10);
