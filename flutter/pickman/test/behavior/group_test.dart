// Unit tests for nextInGroup: AC8.

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/group.dart';

bool _never(int _) => false;

void main() {
  group('nextInGroup in a row', () {
    test('ArrowRight goes forward', () {
      expect(nextInGroup(3, 0, LogicalKeyboardKey.arrowRight, _never), 1);
    });

    test('ArrowLeft goes backward', () {
      expect(nextInGroup(3, 1, LogicalKeyboardKey.arrowLeft, _never), 0);
    });

    test('wraps from last to first with loop', () {
      expect(nextInGroup(3, 2, LogicalKeyboardKey.arrowRight, _never), 0);
    });

    test('wraps from first to last with loop', () {
      expect(nextInGroup(3, 0, LogicalKeyboardKey.arrowLeft, _never), 2);
    });

    test('does not wrap without loop', () {
      expect(
        nextInGroup(
          3,
          2,
          LogicalKeyboardKey.arrowRight,
          _never,
          const GroupOptions(loop: false),
        ),
        isNull,
      );
    });

    test('Home goes to the first', () {
      expect(nextInGroup(3, 2, LogicalKeyboardKey.home, _never), 0);
    });

    test('End goes to the last', () {
      expect(nextInGroup(3, 0, LogicalKeyboardKey.end, _never), 2);
    });

    test('skips disabled entries forward', () {
      expect(
        nextInGroup(4, 0, LogicalKeyboardKey.arrowRight, (i) => i == 1),
        2,
      );
    });

    test('skips disabled entries backward', () {
      expect(nextInGroup(4, 2, LogicalKeyboardKey.arrowLeft, (i) => i == 1), 0);
    });

    test('Home skips disabled', () {
      expect(nextInGroup(3, 2, LogicalKeyboardKey.home, (i) => i == 0), 1);
    });

    test('End skips disabled', () {
      expect(nextInGroup(3, 0, LogicalKeyboardKey.end, (i) => i == 2), 1);
    });

    test('returns null when all are disabled', () {
      expect(
        nextInGroup(3, 0, LogicalKeyboardKey.arrowRight, (_) => true),
        isNull,
      );
    });

    test('returns null for an empty list', () {
      expect(
        nextInGroup(0, null, LogicalKeyboardKey.arrowRight, _never),
        isNull,
      );
    });

    test('returns null for unrelated keys', () {
      expect(nextInGroup(3, 0, LogicalKeyboardKey.space, _never), isNull);
    });

    test('ArrowDown does nothing in a row', () {
      expect(
        nextInGroup(
          3,
          0,
          LogicalKeyboardKey.arrowDown,
          _never,
          const GroupOptions(direction: GroupDirection.row),
        ),
        isNull,
      );
    });
  });

  group('nextInGroup in a column', () {
    test('ArrowDown goes forward', () {
      expect(
        nextInGroup(
          3,
          0,
          LogicalKeyboardKey.arrowDown,
          _never,
          const GroupOptions(direction: GroupDirection.column),
        ),
        1,
      );
    });

    test('ArrowUp goes backward', () {
      expect(
        nextInGroup(
          3,
          1,
          LogicalKeyboardKey.arrowUp,
          _never,
          const GroupOptions(direction: GroupDirection.column),
        ),
        0,
      );
    });

    test('ArrowRight does nothing in a column', () {
      expect(
        nextInGroup(
          3,
          0,
          LogicalKeyboardKey.arrowRight,
          _never,
          const GroupOptions(direction: GroupDirection.column),
        ),
        isNull,
      );
    });
  });

  group('nextInGroup in both directions', () {
    test('all arrow keys work', () {
      const options = GroupOptions(direction: GroupDirection.both);
      expect(
        nextInGroup(3, 0, LogicalKeyboardKey.arrowRight, _never, options),
        1,
      );
      expect(
        nextInGroup(3, 0, LogicalKeyboardKey.arrowDown, _never, options),
        1,
      );
      expect(
        nextInGroup(3, 1, LogicalKeyboardKey.arrowLeft, _never, options),
        0,
      );
      expect(nextInGroup(3, 1, LogicalKeyboardKey.arrowUp, _never, options), 0);
    });
  });

  group('nextInGroup from null (no active)', () {
    test('ArrowRight starts at the first', () {
      expect(nextInGroup(3, null, LogicalKeyboardKey.arrowRight, _never), 0);
    });

    test('ArrowLeft starts at the last', () {
      expect(nextInGroup(3, null, LogicalKeyboardKey.arrowLeft, _never), 2);
    });
  });
}
