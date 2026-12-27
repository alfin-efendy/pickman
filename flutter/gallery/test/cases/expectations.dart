// What a case expects, compared with what the runner found. Each difference is one line that says
// both.

import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import 'access.dart';
import 'contract.dart';
import 'scene.dart';
import 'stage.dart';

/// What came out of a case beside what stands on the screen.
typedef Outcome = ({
  CaseContract contract,
  Json options,
  List<List<Object?>> events,
  Stage stage,
});

List<String> compare(Json expected, Outcome outcome) => [
  for (final key in _keys.keys)
    if (expected.containsKey(key))
      for (final fault in _keys[key]!(expected[key], outcome)) '$key: $fault',
  for (final key in expected.keys)
    if (!_keys.containsKey(key)) '$key: the runner does not know this key',
];

/// One function for each key of `expect`. Each gives the faults that it finds.
final Map<String, List<String> Function(Object? expected, Outcome outcome)>
_keys = {
  'options': (expected, outcome) => _each(
    expected,
    // Null is what the component or the case has set, and not the default.
    (name) => outcome.options.containsKey(name)
        ? outcome.options[name]
        : outcome.contract.defaultOf(name),
  ),
  'events': (expected, outcome) =>
      _events((expected! as List<Object?>).cast(), outcome.events),
  'focus': (expected, outcome) {
    if (expected is String) {
      final placed = partCalled(expected);
      if (placed != null &&
          focused != null &&
          focusOf(placed, outcome.contract) == focused) {
        return const [];
      }
    }
    final found = focusedPart(outcome.contract);
    return expected == found
        ? const []
        : ['expected ${expected ?? 'nothing'}, found ${found ?? 'nothing'}'];
  },
  'visible': (expected, outcome) => _each(
    expected,
    (name) => switch (partCalled(name)) {
      final placed? => seenOf(placed) != null,
      null => false,
    },
  ),
  'access': (expected, outcome) {
    final tree = expected! as Json;
    final role = tree['role'] as String?;
    final contract = outcome.contract;
    return _access(
      tree,
      accessOfComponent(contract, role == null ? contract.roles : {role}),
      isSilent: !nodesOfItself(contract).any((node) => node.speaks),
    );
  },
  'accessOf': (expected, outcome) => _ofParts(
    expected,
    (placed, tree) =>
        _access(tree, accessOfPart(placed), isSilent: isSilent(placed)),
  ),
  'announced': (expected, outcome) => _one(expected, outcome.stage.announced),
  'selection': (expected, outcome) {
    final value = focused?.context
        ?.findAncestorStateOfType<EditableTextState>()
        ?.textEditingValue;
    return _one(expected, switch (value) {
      TextEditingValue(:final selection, :final text) when selection.isValid =>
        selection.textInside(text),
      _ => null,
    });
  },
  'size': (expected, outcome) => _ofParts(expected, (placed, size) {
    final rect = rectOf(placed);
    final found = {'width': rect.width, 'height': rect.height};
    return [
      for (final MapEntry(key: way, :value) in size.entries)
        if ((found[way]! - (value! as num)).abs() > _tolerance)
          '$way: expected ${_number(value as num)}, found ${_number(found[way]!)}',
    ];
  }),
  'place': (expected, outcome) => [
    for (final relation in (expected! as List<Object?>).cast<List<Object?>>())
      ?_place(relation.cast()),
  ],
  'moving': (expected, outcome) => _one(expected, outcome.stage.asksForFrames),
};

/// How far a size and a place may be from what the case says.
const _tolerance = 0.5;

List<String> _one(Object? expected, Object? found) =>
    _equal(expected, found) ? const [] : [_differs(expected, found)];

List<String> _each(Object? expected, Object? Function(String name) find) => [
  for (final MapEntry(key: name, :value) in (expected! as Json).entries)
    for (final fault in _one(value, find(name))) '$name: $fault',
];

/// The same for something that each part of a map has.
List<String> _ofParts(
  Object? expected,
  List<String> Function(Placed placed, Json expected) compare,
) => [
  for (final MapEntry(key: name, :value) in (expected! as Json).entries)
    for (final fault in switch (partCalled(name)) {
      final placed? => compare(placed, value! as Json),
      null => const ['there is no such part on the screen'],
    })
      '$name: $fault',
];

List<String> _events(List<List<Object?>> expected, List<List<Object?>> found) {
  if (_equal(expected, found)) return const [];
  final tooMany = [...found];
  final missing = <List<Object?>>[];
  for (final event in expected) {
    final at = tooMany.indexWhere((other) => _equal(event, other));
    at < 0 ? missing.add(event) : tooMany.removeAt(at);
  }
  final why = [
    for (final event in missing) '${jsonEncode(event)} is missing',
    for (final event in tooMany) '${jsonEncode(event)} is too many',
  ];
  return [
    '${_differs(expected, found)}: '
        '${why.isEmpty ? 'they are out of order' : why.join(', ')}',
  ];
}

List<String> _access(Json expected, Access? access, {required bool isSilent}) {
  final role = expected['role'] as String?;
  return [
    for (final MapEntry(:key, :value) in expected.entries)
      if (key != 'role' || !_hasRole(role!, access, isSilent: isSilent))
        for (final fault in _one(value, access?.read(key, role: role)))
          '$key: $fault',
  ];
}

/// Flutter does not announce a separator at all. `none` is said of what has no role, also of what is
/// hidden from screen readers.
bool _hasRole(String role, Access? access, {required bool isSilent}) =>
    switch (role) {
      'separator' => isSilent,
      'none' => isSilent || !(access?.hasRole ?? false),
      _ => false,
    };

String? _place(List<String> relation) {
  final [name, how, other] = relation;
  final said = 'expected $name $how $other';
  final (one, two) = (partCalled(name), partCalled(other));
  if (one == null || two == null) {
    return '$said: there is no part ${one == null ? name : other} on the screen';
  }
  final (a, b) = (rectOf(one), rectOf(two));
  final isLeft = a.right <= b.left + _tolerance;
  final isRight = a.left >= b.right - _tolerance;
  final holds = switch (how) {
    'above' => a.bottom <= b.top + _tolerance,
    'below' => a.top >= b.bottom - _tolerance,
    'before' => isRightToLeft(two) ? isRight : isLeft,
    'after' => isRightToLeft(two) ? isLeft : isRight,
    'inside' =>
      a.left >= b.left - _tolerance &&
          a.top >= b.top - _tolerance &&
          a.right <= b.right + _tolerance &&
          a.bottom <= b.bottom + _tolerance,
    _ => throw ArgumentError.value(how, 'place', 'is no relation of a case'),
  };
  return holds
      ? null
      : '$said, found $name at ${_rect(a)} and $other at ${_rect(b)}';
}

String _differs(Object? expected, Object? found) =>
    'expected ${_shown(expected)}, found ${_shown(found)}';

String _shown(Object? value) => value == null ? 'nothing' : jsonEncode(value);

String _rect(Rect rect) =>
    '${_number(rect.left)}, ${_number(rect.top)} '
    'to ${_number(rect.right)}, ${_number(rect.bottom)}';

String _number(num value) => value == value.roundToDouble()
    ? '${value.round()}'
    : value.toStringAsFixed(2);

bool _equal(Object? one, Object? other) => switch ((one, other)) {
  (final List<Object?> one, final List<Object?> other) =>
    one.length == other.length &&
        one.indexed.every((entry) => _equal(entry.$2, other[entry.$1])),
  (final Map<Object?, Object?> one, final Map<Object?, Object?> other) =>
    setEquals(one.keys.toSet(), other.keys.toSet()) &&
        one.keys.every((key) => _equal(one[key], other[key])),
  _ => one == other,
};
