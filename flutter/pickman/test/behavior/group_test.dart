// Unit tests for nextInGroup: AC8 of ticket 39.

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/group.dart';

const left = LogicalKeyboardKey.arrowLeft;
const right = LogicalKeyboardKey.arrowRight;
const up = LogicalKeyboardKey.arrowUp;
const down = LogicalKeyboardKey.arrowDown;
const home = LogicalKeyboardKey.home;
const end = LogicalKeyboardKey.end;

/// Entries of which those at [disabled] are disabled.
List<GroupEntry> entriesOf(int length, {Set<int> disabled = const {}}) => [
  for (var index = 0; index < length; index++)
    (id: 'entry $index', disabled: disabled.contains(index)),
];

void main() {
  for (final (direction, forward, back, others) in [
    (GroupDirection.row, [right], [left], [up, down]),
    (GroupDirection.column, [down], [up], [left, right]),
    (GroupDirection.both, [right, down], [left, up], <LogicalKeyboardKey>[]),
  ]) {
    group('in the direction ${direction.name}', () {
      for (final loop in [true, false]) {
        group(loop ? 'with loop' : 'without loop', () {
          int? next(List<GroupEntry> entries, int? active, key) => nextInGroup(
            entries,
            active,
            key,
            GroupOptions(direction: direction, loop: loop),
          );

          test('the arrows go to the neighbours', () {
            for (final key in forward) {
              expect(next(entriesOf(3), 0, key), 1);
            }
            for (final key in back) {
              expect(next(entriesOf(3), 1, key), 0);
            }
          });

          test('the arrows ${loop ? 'go round' : 'stop'} at the ends', () {
            for (final key in forward) {
              expect(next(entriesOf(3), 2, key), loop ? 0 : null);
            }
            for (final key in back) {
              expect(next(entriesOf(3), 0, key), loop ? 2 : null);
            }
          });

          test('the arrows skip what is disabled, also at the ends', () {
            final entries = entriesOf(5, disabled: {0, 2, 4});
            for (final key in forward) {
              expect(next(entries, 1, key), 3);
              expect(next(entries, 3, key), loop ? 1 : null);
            }
            for (final key in back) {
              expect(next(entries, 3, key), 1);
              expect(next(entries, 1, key), loop ? 3 : null);
            }
          });

          test('Home and End go to the first and to the last one that is not '
              'disabled', () {
            expect(next(entriesOf(3), 2, home), 0);
            expect(next(entriesOf(3), 0, end), 2);
            final entries = entriesOf(5, disabled: {0, 4});
            expect(next(entries, 3, home), 1);
            expect(next(entries, 1, end), 3);
          });

          test('from outside the arrows go to the first and to the last', () {
            for (final key in forward) {
              expect(next(entriesOf(3), null, key), 0);
            }
            for (final key in back) {
              expect(next(entriesOf(3), null, key), 2);
            }
          });

          test('nothing comes when all are disabled or there are none', () {
            for (final key in [...forward, ...back, home, end]) {
              expect(next(entriesOf(2, disabled: {0, 1}), 0, key), isNull);
              expect(next(const [], null, key), isNull);
            }
          });

          test('any other key does nothing', () {
            for (final key in [...others, LogicalKeyboardKey.space]) {
              expect(next(entriesOf(3), 1, key), isNull);
            }
          });
        });
      }
    });
  }

  test('without options it is a row with loop', () {
    expect(nextInGroup(entriesOf(3), 2, right), 0);
    expect(nextInGroup(entriesOf(3), 0, down), isNull);
  });

  test('of two entries with one value the first one has it, and both have an '
      'id', () {
    final entries = groupEntries([
      (value: 'a', disabled: false),
      (value: 'b', disabled: true),
      (value: 'a', disabled: false),
    ]);
    expect(entries.first.id, entryWith('a'));
    expect({for (final entry in entries) entry.id}, hasLength(3));
    expect([for (final entry in entries) entry.disabled], [false, true, false]);
  });
}
