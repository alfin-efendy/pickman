import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/placement.dart';

/// A trigger of 100 by 40 in the middle of a window of 600 by 400.
const window = Rect.fromLTWH(0, 0, 600, 400);
const middle = Rect.fromLTWH(250, 180, 100, 40);
const small = Size(160, 80);

(Offset, PanelSide, double) place(
  Rect trigger, {
  Size panel = small,
  Rect within = window,
  PanelSide side = PanelSide.bottom,
  PanelAlign align = PanelAlign.start,
  TextDirection direction = TextDirection.ltr,
  Rect? screen,
}) {
  final found = placePanel(
    trigger,
    panel,
    within,
    side,
    align,
    direction: direction,
    screen: screen,
  );
  return (found.position, found.side, found.maxHeight);
}

void main() {
  test('it stands 8 from its trigger, on each of the four sides', () {
    // Above and below there are 180, and 164 without the two distances. Beside it there is all the height.
    expect(place(middle), (const Offset(250, 228), PanelSide.bottom, 164.0));
    expect(place(middle, side: PanelSide.top), (
      const Offset(250, 92),
      PanelSide.top,
      164.0,
    ));
    expect(place(middle, side: PanelSide.right), (
      const Offset(358, 180),
      PanelSide.right,
      384.0,
    ));
    expect(place(middle, side: PanelSide.left), (
      const Offset(82, 180),
      PanelSide.left,
      384.0,
    ));
  });

  test('it keeps to the start, the middle or the end of its trigger', () {
    Offset at(
      PanelSide side,
      PanelAlign align, [
      TextDirection direction = TextDirection.ltr,
    ]) => place(middle, side: side, align: align, direction: direction).$1;
    expect(at(PanelSide.bottom, PanelAlign.center).dx, 220);
    expect(at(PanelSide.bottom, PanelAlign.end).dx, 190);
    expect(at(PanelSide.right, PanelAlign.center).dy, 160);
    expect(at(PanelSide.right, PanelAlign.end).dy, 140);
    // Where text runs to the left, the start of the trigger is its right end.
    expect(at(PanelSide.bottom, PanelAlign.start, TextDirection.rtl).dx, 190);
    expect(at(PanelSide.top, PanelAlign.end, TextDirection.rtl).dx, 250);
    expect(
      at(PanelSide.right, PanelAlign.start, TextDirection.rtl),
      const Offset(358, 180),
    );
  });

  test(
    'it goes to the other side when it does not fit and there is more room',
    () {
      const low = Rect.fromLTWH(250, 340, 100, 40);
      const high = Rect.fromLTWH(250, 20, 100, 40);
      const right = Rect.fromLTWH(480, 180, 100, 40);
      const left = Rect.fromLTWH(20, 180, 100, 40);
      expect(place(low), (const Offset(250, 252), PanelSide.top, 324.0));
      expect(place(high, side: PanelSide.top), (
        const Offset(250, 68),
        PanelSide.bottom,
        324.0,
      ));
      expect(place(right, side: PanelSide.right), (
        const Offset(312, 180),
        PanelSide.left,
        384.0,
      ));
      expect(place(left, side: PanelSide.left), (
        const Offset(128, 180),
        PanelSide.right,
        384.0,
      ));
    },
  );

  test('it stays where it just fits, and where the other side has no more', () {
    expect(place(middle, panel: const Size(160, 164)).$2, PanelSide.bottom);
    expect(place(middle, panel: const Size(160, 165)).$2, PanelSide.bottom);
    // One lower, there are 163 below and 165 above.
    const lower = Rect.fromLTWH(250, 181, 100, 40);
    expect(place(lower, panel: const Size(160, 163)).$2, PanelSide.bottom);
    expect(place(lower, panel: const Size(160, 164)).$2, PanelSide.top);
  });

  test('it slides along its trigger until it keeps 8 to both edges', () {
    const right = Rect.fromLTWH(520, 180, 70, 40);
    const left = Rect.fromLTWH(4, 180, 70, 40);
    expect(place(right).$1.dx, 432);
    expect(place(left).$1.dx, 8);
    expect(place(left, align: PanelAlign.end).$1.dx, 8);
    const low = Rect.fromLTWH(250, 350, 100, 40);
    const high = Rect.fromLTWH(250, 2, 100, 40);
    expect(place(low, side: PanelSide.right).$1.dy, 312);
    expect(place(high, side: PanelSide.right).$1.dy, 8);
  });

  test('it is no higher than the room there is', () {
    const large = Size(160, 1000);
    expect(place(middle, panel: large), (
      const Offset(250, 228),
      PanelSide.bottom,
      164.0,
    ));
    // Above, it stands on its trigger with the height that it gets.
    expect(place(middle, panel: large, side: PanelSide.top), (
      const Offset(250, 8),
      PanelSide.top,
      164.0,
    ));
    expect(place(middle, panel: large, side: PanelSide.right), (
      const Offset(358, 8),
      PanelSide.right,
      384.0,
    ));
    expect(place(window, panel: large).$3, 0, reason: 'no room is not less');
  });

  test('beside a trigger with no room, it covers that and not the edge', () {
    const phone = Rect.fromLTWH(0, 0, 390, 812);
    const trigger = Rect.fromLTWH(140, 380, 100, 40);
    const panel = Size(200, 80);
    // 134 are left at the right, and 124 at the left.
    for (final side in [PanelSide.right, PanelSide.left]) {
      expect(place(trigger, panel: panel, within: phone, side: side), (
        const Offset(182, 380),
        PanelSide.right,
        796.0,
      ));
    }
    const other = Rect.fromLTWH(150, 380, 100, 40);
    expect(place(other, panel: panel, within: phone, side: PanelSide.left), (
      const Offset(8, 380),
      PanelSide.left,
      796.0,
    ));
  });

  group('when its trigger leaves the window, it goes with it', () {
    test('above and below', () {
      expect(place(middle.shift(const Offset(0, -400))).$1.dy, -172);
      final (at, side, height) = place(middle.shift(const Offset(0, 500)));
      expect((at.dy, side), (592.0, PanelSide.top));
      expect(height, 384, reason: 'never higher than the window');
    });

    test('along the trigger', () {
      final right = middle.shift(const Offset(500, 0));
      expect(place(right).$1.dx, right.left - small.width);
      final left = middle.shift(const Offset(-500, 0));
      expect(place(left).$1.dx, left.right);
    });
  });

  test('its window may begin elsewhere, and end above the keyboard', () {
    const shown = Rect.fromLTRB(100, 50, 600, 260);
    expect(place(middle, within: shown), (
      const Offset(250, 92),
      PanelSide.top,
      114.0,
    ));
  });

  group('a trigger under the keyboard has not left the window: the panel', () {
    // The keyboard takes the lower 150 of the screen.
    const above = Rect.fromLTRB(0, 0, 600, 250);
    (Offset, PanelSide, double) over(
      Rect trigger, {
      Size panel = small,
      PanelSide side = PanelSide.bottom,
    }) =>
        place(trigger, panel: panel, side: side, within: above, screen: window);

    test('stands 8 above the keyboard', () {
      final low = middle.shift(const Offset(0, 140));
      for (final side in [PanelSide.bottom, PanelSide.top]) {
        expect(over(low, side: side), (
          const Offset(250, 162),
          PanelSide.top,
          234.0,
        ));
      }
      expect(over(low, side: PanelSide.right).$1, const Offset(358, 162));
      expect(over(low, side: PanelSide.left).$1, const Offset(82, 162));
    });

    test('scrolls when it is too high for what is left', () {
      final low = middle.shift(const Offset(0, 140));
      expect(over(low, panel: const Size(160, 900)), (
        const Offset(250, 8),
        PanelSide.top,
        234.0,
      ));
    });

    test('stays at one that is partly covered', () {
      final half = middle.shift(const Offset(0, 50));
      expect(over(half), (const Offset(250, 142), PanelSide.top, 214.0));
      final edge = middle.shift(const Offset(0, 65));
      expect(over(edge, side: PanelSide.right).$1.dy, 162);
    });

    test('goes with one that leaves the screen itself', () {
      final gone = middle.shift(const Offset(0, 220));
      expect(over(gone).$1.dy, gone.top - 8 - small.height);
      expect(over(gone, side: PanelSide.right).$1.dy, gone.top - small.height);
      final left = middle.shift(const Offset(-400, 140));
      expect(over(left).$1.dx, left.right);
    });
  });

  test('the two distances may be others', () {
    final found = placePanel(
      const Rect.fromLTWH(500, 180, 40, 40),
      small,
      window,
      PanelSide.bottom,
      PanelAlign.start,
      gap: 4,
      edge: 20,
    );
    expect(found.position, const Offset(420, 224));
    expect(found.maxHeight, 156);
  });
}
