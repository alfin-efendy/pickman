/// Keyboard navigation in a group of entries: the arrow keys, Home and End.
library;

import 'package:flutter/services.dart';

/// Which directions are accepted.
enum GroupDirection { row, column, both }

/// The options for [nextInGroup].
class GroupOptions {
  const GroupOptions({this.direction = GroupDirection.row, this.loop = true});

  final GroupDirection direction;

  /// Whether the last item leads to the first, and the first to the last.
  final bool loop;
}

/// An entry of a group, as far as its focus and its keys ask for it. By [id] it is known again when the
/// application adds an entry or puts them into another order. A [disabled] one is skipped.
typedef GroupEntry = ({Object id, bool disabled});

/// The id of an entry: its value, and how many entries before it have the same one.
typedef EntryId = ({String value, int nth});

/// The id of the entry that has a value. Of several with one value the first one has it.
EntryId entryWith(String value) => (value: value, nth: 0);

/// The entries of a component, from the value of each and whether it is disabled.
List<GroupEntry> groupEntries(
  Iterable<({String value, bool disabled})> entries,
) {
  final before = <String, int>{};
  return [
    for (final (:value, :disabled) in entries)
      (
        id: (
          value: value,
          nth: before.update(value, (count) => count + 1, ifAbsent: () => 0),
        ),
        disabled: disabled,
      ),
  ];
}

/// The index of the entry of [entries] that [key] leads to from the one at [active], or from outside
/// without one. Returns null when the key does not apply, no entry is enabled, or the direction does not
/// match.
int? nextInGroup(
  List<GroupEntry> entries,
  int? active,
  LogicalKeyboardKey key, [
  GroupOptions options = const GroupOptions(),
]) {
  final isRow = options.direction != GroupDirection.column;
  final isColumn = options.direction != GroupDirection.row;
  final length = entries.length;

  // Home and End come in from outside, before the first entry and behind the last.
  final (int from, int step) = switch (key) {
    LogicalKeyboardKey.arrowRight when isRow => (active ?? -1, 1),
    LogicalKeyboardKey.arrowDown when isColumn => (active ?? -1, 1),
    LogicalKeyboardKey.arrowLeft when isRow => (active ?? length, -1),
    LogicalKeyboardKey.arrowUp when isColumn => (active ?? length, -1),
    LogicalKeyboardKey.home => (-1, 1),
    LogicalKeyboardKey.end => (length, -1),
    _ => (0, 0),
  };
  if (step == 0) return null;

  for (var way = 1; way <= length; way++) {
    var index = from + step * way;
    if (options.loop) {
      index %= length;
    } else if (index < 0 || index >= length) {
      return null;
    }
    if (!entries[index].disabled) return index;
  }
  return null;
}
