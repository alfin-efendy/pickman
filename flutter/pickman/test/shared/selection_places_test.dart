// The places of two handles and a toolbar, in many windows: what has to hold wherever the selection stands. The tests
// look for a place themselves, point by point, and compare.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/selection_places.dart';

const _drop = 20.0;
const _area = 48.0;
const _gap = 8.0;
const _edge = 8.0;

/// A selection from one point below the text to another, in a line of 20.
typedef _Scene = ({Size window, Offset from, Offset to, Size toolbar});

Rect _startOf(_Scene scene) =>
    scene.from - const Offset(_drop, 0) & const Size.square(_drop);
Rect _endOf(_Scene scene) => scene.to & const Size.square(_drop);

Rect _aroundOf(_Scene scene) => Rect.fromLTRB(
  scene.from.dy == scene.to.dy ? scene.from.dx : 16,
  scene.from.dy - 20,
  scene.from.dy == scene.to.dy ? scene.to.dx : scene.window.width - 16,
  scene.to.dy + _drop,
).intersect(Offset.zero & scene.window);

SelectionPlaces _placesOf(_Scene scene) => SelectionRoom(
  start: _startOf(scene),
  end: _endOf(scene),
  area: _area,
  window: Offset.zero & scene.window,
  screen: Offset.zero & scene.window,
).placesFor(scene.toolbar, _aroundOf(scene), gap: _gap, edge: _edge);

bool _holds(Rect outer, Rect inner) =>
    outer.inflate(0.001).expandToInclude(inner) == outer.inflate(0.001);

bool _meet(Rect one, Rect other) => one.deflate(0.001).overlaps(other);

void main() {
  final scenes = <_Scene>[
    for (final (window, toolbar) in const [
      (Size(360, 250), Size(256, 64)),
      (Size(360, 120), Size(256, 64)),
      (Size(360, 120), Size(320, 64)),
      (Size(300, 84), Size(192, 64)),
      (Size(360, 640), Size(320, 64)),
    ])
      for (var x = 0.0; x <= window.width; x += 45)
        for (var y = 20.0; y < window.height; y += 28)
          for (final to in [
            // A letter, some words, and some lines.
            Offset(x + 8, y),
            Offset(x + 90, y),
            Offset(40, y + 40),
            Offset(200, y + 20),
            Offset(280, y + 100),
          ])
            if (to.dx <= window.width && to.dy < window.height)
              (window: window, from: Offset(x, y), to: to, toolbar: toolbar),
  ];

  test('there are scenes with and without room', () {
    expect(scenes.length, greaterThan(500));
  });

  test('a press area is 48 by 48, in the window, around what is seen of its '
      'drop', () {
    for (final scene in scenes) {
      final window = Offset.zero & scene.window;
      final SelectionPlaces(:areas) = _placesOf(scene);
      for (final (drop, area) in [
        (_startOf(scene), areas.start),
        (_endOf(scene), areas.end),
      ]) {
        if (area == null) continue;
        expect(area.size, const Size.square(_area), reason: '$scene');
        expect(_holds(area, drop.intersect(window)), isTrue, reason: '$scene');
        expect(_holds(window, area), isTrue, reason: '$scene');
      }
    }
  });

  test('the toolbar covers no drop where the window has a place for that, and '
      'the handles that it covers are away', () {
    var covers = 0;
    for (final scene in scenes) {
      final (:toolbar, :areas) = _placesOf(scene);
      final place = toolbar! & scene.toolbar;
      final room = (Offset.zero & scene.window).deflate(_edge);
      expect(_holds(room, place), isTrue, reason: '$scene');
      final drops = [_startOf(scene), _endOf(scene)];
      final seen = [
        for (final drop in drops) drop.intersect(Offset.zero & scene.window),
      ].where((drop) => drop.width > 0 && drop.height > 0);
      expect(
        [areas.start == null, areas.end == null],
        [
          for (final drop in drops)
            !seen.contains(drop.intersect(Offset.zero & scene.window)) ||
                _meet(place, drop.intersect(Offset.zero & scene.window)),
        ],
        reason: '$scene',
      );
      if (!seen.any((drop) => _meet(place, drop))) continue;
      covers++;
      for (var x = room.left; x + place.width <= room.right; x += 2) {
        for (var y = room.top; y + place.height <= room.bottom; y += 2) {
          final other = Offset(x, y) & scene.toolbar;
          expect(
            seen.any((drop) => _meet(other, drop)),
            isTrue,
            reason: 'it could be at $other in $scene',
          );
        }
      }
    }
    expect(covers, greaterThan(0));
  });

  test('two press areas share nothing where both have room beside each other, '
      'and none lies under the toolbar', () {
    for (final scene in scenes) {
      final (:toolbar, :areas) = _placesOf(scene);
      final HandleAreas(:start, :end) = areas;
      if (start == null || end == null) continue;
      final place = toolbar! & scene.toolbar;
      final drops = (_startOf(scene), _endOf(scene));
      // Side by side, or one below the other.
      final isBeside =
          drops.$1.right >= _area &&
          drops.$2.left <= scene.window.width - _area &&
          drops.$1.right <= drops.$2.left;
      // In a low window the toolbar takes a piece of what both would need.
      if (!isBeside || scene.window.height < 250) continue;
      expect(_meet(start, end), isFalse, reason: '$scene');
      // Far enough from the upper edge, so that they can move up.
      if (drops.$1.top < 28 || drops.$2.top < 28) continue;
      if (drops.$1.bottom > scene.window.height) continue;
      if (drops.$2.bottom > scene.window.height) continue;
      expect(_meet(start, place), isFalse, reason: '$scene');
      expect(_meet(end, place), isFalse, reason: '$scene');
    }
  });

  test('without room for both they share as little as may be', () {
    // A letter at the left edge: the one behind it has all of its area.
    final areas = SelectionRoom(
      start: const Rect.fromLTWH(-4, 100, _drop, _drop),
      end: const Rect.fromLTWH(30, 100, _drop, _drop),
      area: _area,
      window: const Rect.fromLTWH(0, 0, 800, 600),
      screen: const Rect.fromLTWH(0, 0, 800, 600),
    ).areasBeside(null);
    expect([areas.start!.left, areas.start!.right], [0, 48]);
    expect([areas.end!.left, areas.end!.right], [30, 78]);
  });

  test('a drop in a safe area keeps its press area on the screen', () {
    const screen = Rect.fromLTWH(0, 0, 400, 800);
    const window = Rect.fromLTRB(0, 60, 400, 760);
    SelectionRoom at(double top) => SelectionRoom(
      start: Rect.fromLTWH(100, top, _drop, _drop),
      end: null,
      area: _area,
      window: window,
      screen: screen,
    );
    expect(at(62).areasBeside(null).start!.top, 60, reason: 'in the window');
    expect(at(50).areasBeside(null).start!.top, 36, reason: 'half in the bar');
    expect(at(2).areasBeside(null).start!.top, 0);
    expect(at(62).areasBeside(null).end, isNull);
  });
}
