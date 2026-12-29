/// Keyboard navigation in a group of entries: ArrowLeft, ArrowRight, Home and End.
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

/// The index of the entry that [key] leads to from [active] in a list of [length] entries, where
/// [isDisabled] tells which ones are skipped. Returns null when the key does not apply, the group
/// is empty of enabled entries, or the direction does not match.
int? nextInGroup(
  int length,
  int? active,
  LogicalKeyboardKey key,
  bool Function(int index) isDisabled, [
  GroupOptions options = const GroupOptions(),
]) {
  if (length == 0) return null;

  final isRow =
      options.direction == GroupDirection.row ||
      options.direction == GroupDirection.both;
  final isColumn =
      options.direction == GroupDirection.column ||
      options.direction == GroupDirection.both;

  final int step;
  if ((key == LogicalKeyboardKey.arrowRight && isRow) ||
      (key == LogicalKeyboardKey.arrowDown && isColumn)) {
    step = 1;
  } else if ((key == LogicalKeyboardKey.arrowLeft && isRow) ||
      (key == LogicalKeyboardKey.arrowUp && isColumn)) {
    step = -1;
  } else if (key == LogicalKeyboardKey.home) {
    return _first(length, isDisabled);
  } else if (key == LogicalKeyboardKey.end) {
    return _last(length, isDisabled);
  } else {
    return null;
  }

  final from = active ?? (step > 0 ? -1 : length);
  return _step(length, from, step, isDisabled, options.loop);
}

int? _step(
  int length,
  int from,
  int step,
  bool Function(int) isDisabled,
  bool loop,
) {
  for (var i = 1; i <= length; i++) {
    var index = from + step * i;
    if (loop) {
      index = index % length;
    } else if (index < 0 || index >= length) {
      return null;
    }
    if (!isDisabled(index)) return index;
  }
  return null;
}

int? _first(int length, bool Function(int) isDisabled) {
  for (var i = 0; i < length; i++) {
    if (!isDisabled(i)) return i;
  }
  return null;
}

int? _last(int length, bool Function(int) isDisabled) {
  for (var i = length - 1; i >= 0; i--) {
    if (!isDisabled(i)) return i;
  }
  return null;
}
