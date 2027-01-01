/// Where a panel stands beside its trigger, as section 2 of the components says.
library;

import 'dart:math' as math;
import 'dart:ui';

import '../tokens/tokens.dart';

/// The side of the trigger that a panel stands on.
enum PanelSide {
  top,
  right,
  bottom,
  left;

  /// Whether the panel stands beside its trigger, and not above or below it.
  bool get isBeside => this == left || this == right;

  PanelSide get opposite => switch (this) {
    top => bottom,
    right => left,
    bottom => top,
    left => right,
  };
}

/// Which end of the trigger a panel keeps to. For a panel above or below, start is where a line of text
/// starts. For one beside the trigger it is the upper end.
enum PanelAlign { start, center, end }

/// What [placePanel] finds: the upper left corner of the panel, the side that it really stands on, and how
/// high it can be there. What does not fit in that height scrolls.
class PanelPlace {
  const PanelPlace({
    required this.position,
    required this.side,
    required this.maxHeight,
  });

  final Offset position;
  final PanelSide side;
  final double maxHeight;
}

/// The place of a [panel] that is as large as it likes, beside its [trigger] and in the [window], which holds
/// neither the safe areas of a phone nor its on-screen keyboard.
///
/// It stands [gap] from the trigger and keeps [edge] to every edge, 8 unless a contract says otherwise. It
/// goes to the opposite side when it does not fit on its own and has more room there, and slides along the
/// trigger to keep its distance to the edges. It stays at a trigger that leaves the window.
///
/// [screen] is all that can be seen, where [window] is less than that. A trigger that lies between the two,
/// under the keyboard or in a safe area, has not left the window, so the panel stays in the window without it.
///
/// Where it fits on neither side of the trigger, it covers a piece of that and keeps its distance to the
/// edge, because what leaves the window cannot be reached. Above or below the trigger it scrolls in the room
/// that there is, and covers the trigger only where there is none at all. Then it keeps its distance to every
/// edge until all of the trigger has left the window.
PanelPlace placePanel(
  Rect trigger,
  Size panel,
  Rect window,
  PanelSide side,
  PanelAlign align, {
  TextDirection direction = TextDirection.ltr,
  Rect? screen,
  double? gap,
  double? edge,
}) {
  final away = gap ?? PmSpace.base.s8;
  final room = window.deflate(edge ?? PmSpace.base.s8);
  double roomOn(PanelSide side) => switch (side) {
    PanelSide.top => trigger.top - away - room.top,
    PanelSide.right => room.right - trigger.right - away,
    PanelSide.bottom => room.bottom - trigger.bottom - away,
    PanelSide.left => trigger.left - away - room.left,
  };

  final needs = side.isBeside ? panel.width : panel.height;
  final other = side.opposite;
  final isTurned = needs > roomOn(side) && roomOn(other) > roomOn(side);
  final on = isTurned ? other : side;
  final covers = !on.isBeside && roomOn(on) <= 0;
  final maxHeight = math.max(
    0.0,
    on.isBeside || covers ? room.height : math.min(room.height, roomOn(on)),
  );
  final height = math.min(panel.height, maxHeight);
  final width = panel.width;

  final isMirrored = !on.isBeside && direction == TextDirection.rtl;
  double along(double start, double end, double size, double low, double high) {
    final at = switch (align) {
      PanelAlign.center => (start + end - size) / 2,
      PanelAlign.start when !isMirrored => start,
      PanelAlign.end when isMirrored => start,
      _ => end - size,
    };
    if (covers) {
      // There is no edge of the trigger to keep to. How far it has gone is how far the panel goes with it.
      final gone =
          math.max(0.0, start - window.right) +
          math.min(0.0, end - window.left);
      return clampDouble(at - gone, low, math.max(low, high - size)) + gone;
    }
    final inWindow = clampDouble(at, low, math.max(low, high - size));
    // It slides no further than along the trigger, and so leaves the window with it.
    return clampDouble(inWindow, start - size, end);
  }

  final Offset position;
  if (on.isBeside) {
    final fits = width <= roomOn(on);
    final x = switch (on) {
      PanelSide.right when fits => trigger.right + away,
      PanelSide.right => math.max(room.left, room.right - width),
      _ when fits => trigger.left - away - width,
      _ => room.left,
    };
    position = Offset(
      x,
      along(trigger.top, trigger.bottom, height, room.top, room.bottom),
    );
  } else {
    position = Offset(
      along(trigger.left, trigger.right, width, room.left, room.right),
      switch (on) {
        PanelSide.top when covers => room.top,
        PanelSide.top => trigger.top - away - height,
        _ when covers => room.bottom - height,
        _ => trigger.bottom + away,
      },
    );
  }
  return PanelPlace(
    position: screen != null && screen.overlaps(trigger)
        ? _within(room, position & Size(width, height), window, screen)
        : position,
    side: on,
    maxHeight: maxHeight,
  );
}

/// The place of [panel] in [room], at each edge where the [window] ends before the [screen] does.
Offset _within(Rect room, Rect panel, Rect window, Rect screen) {
  var Offset(dx: x, dy: y) = panel.topLeft;
  if (window.right < screen.right) x = math.min(x, room.right - panel.width);
  if (window.left > screen.left) x = math.max(x, room.left);
  if (window.bottom < screen.bottom) {
    y = math.min(y, room.bottom - panel.height);
  }
  if (window.top > screen.top) y = math.max(y, room.top);
  return Offset(x, y);
}
