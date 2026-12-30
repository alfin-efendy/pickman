/// Where a finger takes the two handles of a text field, and where the toolbar stands beside them. Numbers alone:
/// what is seen of the text comes from the layer.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';

import '../behavior/placement.dart';

/// Where a finger takes each handle, or null for one that is not there.
typedef HandleAreas = ({Rect? start, Rect? end});

/// What stands at a selection: the upper left corner of the toolbar, and the press areas. A handle that is null here
/// is away, because the toolbar lies on it.
typedef SelectionPlaces = ({Offset? toolbar, HandleAreas areas});

/// The places at a selection in a window that nobody can reach out of.
class SelectionRoom {
  const SelectionRoom({
    required this.start,
    required this.end,
    required this.area,
    required this.window,
    required this.screen,
  });

  /// The drop at the start of the selection and the one at its end, or null for one that is not to be seen.
  final Rect? start;
  final Rect? end;

  /// How large a press area is in both directions.
  final double area;

  /// The window without its safe areas and without the on-screen keyboard, and all of it.
  final Rect window;
  final Rect screen;

  Iterable<Rect> get _drops => [?_seen(start), ?_seen(end)];

  /// What the window shows of a drop.
  Rect? _seen(Rect? drop) {
    if (drop == null) return null;
    final seen = drop.intersect(screen);
    return seen.width > 0 && seen.height > 0 ? seen : null;
  }

  /// Puts the toolbar of this size beside what is seen of the selection, which [around] holds with its drops.
  ///
  /// It stands above, or below the drops. When there is no room for that, it lies on the selection where it
  /// covers no drop, as near as may be to its place at the upper edge. Only when the window has no such place
  /// either does it cover one of them.
  SelectionPlaces placesFor(
    Size? toolbar,
    Rect? around, {
    required double gap,
    required double edge,
  }) {
    if (toolbar == null || around == null) {
      return (toolbar: null, areas: areasBeside(null));
    }
    final room = window.deflate(edge);
    PanelPlace beside(Rect trigger) => placePanel(
      trigger,
      toolbar,
      window,
      PanelSide.top,
      PanelAlign.center,
      screen: screen,
      gap: gap,
      edge: edge,
    );

    final place = beside(around);
    final hasRoom = place.maxHeight + precisionErrorTolerance >= toolbar.height;
    final top = room.top + toolbar.height + gap;
    final usual = hasRoom
        ? place.position
        : beside(
            Rect.fromLTRB(
              around.left,
              top,
              around.right,
              math.max(top, window.bottom),
            ),
          ).position;

    final drops = [..._drops];
    bool coversNone(Offset at) =>
        !drops.any((drop) => _meet(at & toolbar, drop));
    Offset onSelection() {
      Offset? near(Iterable<Rect> others) =>
          _nearest(usual, toolbar, room, [...others]);
      final free = areasBeside(null);
      final places = [
        ?near([?free.start, ?free.end]),
        ?near([for (final drop in drops) drop.inflate(gap)]),
        ?near(drops),
        ?near(drops.map(_alwaysTaken)),
      ];
      // The first one that leaves each handle all of its press area, or else the first that covers no drop, or
      // else one that covers a single drop.
      return places.where((at) => _isWhole(at & toolbar)).firstOrNull ??
          places.firstOrNull ??
          _nearestOf(usual, [
            for (final drop in drops) ?near([drop]),
          ]) ??
          usual;
    }

    // A partly scrolled line can put the toolbar below its drops but still less than a finger from the top.
    // Keep it below and move only as far as the press areas need.
    var at = hasRoom && coversNone(usual) ? usual : onSelection();
    if (hasRoom && place.side == PanelSide.bottom && at == usual) {
      for (final drop in drops) {
        final needs = _alwaysTaken(drop);
        if (_meet(at & toolbar, needs) &&
            needs.bottom + toolbar.height <= room.bottom) {
          at = Offset(at.dx, needs.bottom);
        }
      }
    }
    final HandleAreas(:start, :end) = areasBeside(at & toolbar);
    bool isFree(Rect? drop) =>
        _seen(drop) == null || !_meet(at & toolbar, _seen(drop)!);
    return (
      toolbar: at,
      areas: (
        start: isFree(this.start) ? start : null,
        end: isFree(this.end) ? end : null,
      ),
    );
  }

  /// The piece of the press area that cannot move out of the way. Near an edge that can be more than the
  /// drop itself: even pushed right up against the edge the area needs its full width and height.
  Rect _alwaysTaken(Rect drop) {
    final limit = _holds(window, drop) ? window : screen;
    return Rect.fromLTRB(
      math.min(drop.left, limit.right - area),
      math.min(drop.top, limit.bottom - area),
      math.max(drop.right, limit.left + area),
      math.max(drop.bottom, limit.top + area),
    );
  }

  /// The press areas with the toolbar at this place. Each is around its drop. Where the window ends, or beside the
  /// toolbar or the other area, it moves over, and it always holds its drop. When there is no such place for
  /// both, they share as little as may be: the finger then takes the drop that is nearer.
  HandleAreas areasBeside(Rect? toolbar) {
    final starts = _areasOf(_seen(start), _seen(end), toolbar);
    final ends = _areasOf(_seen(end), _seen(start), toolbar);
    if (starts.isEmpty || ends.isEmpty) {
      return (start: starts.firstOrNull?.$1, end: ends.firstOrNull?.$1);
    }
    var best = (start: starts.first.$1, end: ends.first.$1);
    var (least, moved) = (double.infinity, double.infinity);
    for (final (one, byOne) in starts) {
      for (final (other, byOther) in ends) {
        final both = one.intersect(other);
        final shared = _meet(one, other) ? both.width * both.height : 0.0;
        final by = byOne + byOther;
        if (shared > least || shared == least && by >= moved) continue;
        best = (start: one, end: other);
        (least, moved) = (shared, by);
      }
    }
    return best;
  }

  /// Whether each handle that is seen has an area of its own, all of it.
  bool _isWhole(Rect toolbar) {
    final HandleAreas(:start, :end) = areasBeside(toolbar);
    return (start == null || end == null || !_meet(start, end)) &&
        ![?start, ?end].any((area) => _meet(area, toolbar));
  }

  /// The places that an area may have beside the [toolbar], each with how far it has moved, the nearest first. When
  /// the toolbar leaves it none, it lies below that.
  List<(Rect, double)> _areasOf(Rect? drop, Rect? other, Rect? toolbar) {
    if (drop == null) return const [];
    final size = Size.square(math.max(area, drop.longestSide));
    // In a safe area or under the keyboard, a drop is where a finger may not get to anyway.
    final limit = _holds(window, drop) ? window : screen;
    Offset within(Offset center) =>
        _clamp(center - size.center(Offset.zero), size, limit);

    final usual = within(drop.center);
    final apart = other == null
        ? null
        : _apart(drop, usual, other, within(other.center), size, limit);
    final all = [
      for (final x in [
        usual.dx,
        ?apart?.dx,
        if (toolbar != null) ...[toolbar.left - size.width, toolbar.right],
      ])
        for (final y in [
          usual.dy,
          ?apart?.dy,
          if (toolbar != null) ...[toolbar.top - size.height, toolbar.bottom],
        ])
          Offset(x, y) & size,
    ];
    // At its usual place an area is in the window, but a drop that is larger than that may stick out.
    final right = all.where(
      (area) => _holds(area, drop) && _holds(limit, area),
    );
    final free = right.where(
      (area) => toolbar == null || !_meet(area, toolbar),
    );
    double moved(Rect area) => (area.topLeft - usual).distanceSquared;
    return [
      for (final area
          in free.isNotEmpty
              ? free
              : right.isNotEmpty
              ? right
              : [usual & size])
        (area, moved(area)),
    ]..sort((one, other) => one.$2.compareTo(other.$2));
  }

  /// Where the area of [drop] ends beside that of the [other] drop, in both directions. Both move over alike, unless
  /// a drop or the window lets one of them do so less.
  static Offset? _apart(
    Rect drop,
    Offset at,
    Rect other,
    Offset otherAt,
    Size size,
    Rect limit,
  ) {
    double along({
      required (double, double) one,
      required double oneAt,
      required (double, double) two,
      required double twoAt,
      required double size,
      required (double, double) limit,
    }) {
      final isFirst = one.$1 + one.$2 <= two.$1 + two.$2;
      final (first, second) = isFirst ? (one, two) : (two, one);
      final low = math.max(first.$2, limit.$1 + size);
      final high = math.min(second.$1, limit.$2 - size);
      // Where the first one ends and the second one begins. When these cannot be one place, each goes as far as it
      // can.
      final middle = (oneAt + twoAt + size) / 2;
      final between = low > high
          ? (isFirst ? low : high)
          : clampDouble(middle, low, high);
      return isFirst ? between - size : between;
    }

    return Offset(
      along(
        one: (drop.left, drop.right),
        oneAt: at.dx,
        two: (other.left, other.right),
        twoAt: otherAt.dx,
        size: size.width,
        limit: (limit.left, limit.right),
      ),
      along(
        one: (drop.top, drop.bottom),
        oneAt: at.dy,
        two: (other.top, other.bottom),
        twoAt: otherAt.dy,
        size: size.height,
        limit: (limit.top, limit.bottom),
      ),
    );
  }

  /// The place in [room] nearest to [usual] at which [panel] meets none of [others], or null without one.
  static Offset? _nearest(
    Offset usual,
    Size panel,
    Rect room,
    List<Rect> others,
  ) {
    final from = _clamp(usual, panel, room);
    // The nearest one touches a side of one of them, or of two.
    return _nearestOf(usual, [
      for (final x in [
        from.dx,
        for (final other in others) ...[other.left - panel.width, other.right],
      ])
        for (final y in [
          from.dy,
          for (final other in others) ...[
            other.top - panel.height,
            other.bottom,
          ],
        ])
          if (Offset(x, y) & panel case final place
              when _holds(room, place) &&
                  !others.any((other) => _meet(place, other)))
            place.topLeft,
    ]);
  }

  static Offset? _nearestOf(Offset from, List<Offset> places) {
    Offset? best;
    for (final place in places) {
      if (best == null || (place - from).distance < (best - from).distance) {
        best = place;
      }
    }
    return best;
  }

  /// The upper left corner nearest to [at] with which something of this [size] is in [limit].
  static Offset _clamp(Offset at, Size size, Rect limit) => Offset(
    clampDouble(
      at.dx,
      limit.left,
      math.max(limit.left, limit.right - size.width),
    ),
    clampDouble(
      at.dy,
      limit.top,
      math.max(limit.top, limit.bottom - size.height),
    ),
  );

  /// Up to rounding, whether [inner] is in [outer], and whether two overlap.
  static bool _holds(Rect outer, Rect inner) {
    final Rect(:left, :top, :right, :bottom) = outer.inflate(
      precisionErrorTolerance,
    );
    return left <= inner.left &&
        top <= inner.top &&
        right >= inner.right &&
        bottom >= inner.bottom;
  }

  static bool _meet(Rect one, Rect other) =>
      one.deflate(precisionErrorTolerance).overlaps(other);
}
