import 'dart:convert';

import 'package:flutter/services.dart';

typedef Json = Map<String, Object?>;

const _folder = 'assets/contracts/';

/// Every contract of the kit by the name of its file, from the copies in the assets of the gallery.
Future<Map<String, CaseContract>> loadContracts() async {
  final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
  return {
    for (final path in manifest.listAssets())
      if (path.startsWith(_folder) && path.endsWith('.json'))
        path.substring(_folder.length, path.length - '.json'.length):
            CaseContract(jsonDecode(await rootBundle.loadString(path)) as Json),
  };
}

/// What the runner needs of a contract. `bun run check design` has found it sound.
class CaseContract {
  CaseContract(this.json);

  final Json json;

  String get name => json['name']! as String;

  bool get isBuilt => (json['platforms']! as Json)['flutter'] == true;

  /// The cases, as their file writes them.
  List<Json> get cases => (json['cases']! as List<Object?>).cast();

  Json get _options => json['options']! as Json;

  /// The value of an option that nobody sets.
  Object? defaultOf(String option) => (_options[option] as Json?)?['default'];

  /// Whether it names this part, such as `card`, or `row` for `row/large`.
  bool hasPart(String part) =>
      (json['parts']! as Json).containsKey(part.split('/').first);

  /// Whether it gives this part a role of its own, as to the rows of a list.
  bool hasRole(String part) => switch ((json['access']! as Json)['parts']) {
    final Json parts => parts.containsKey(part.split('/').first),
    _ => false,
  };

  /// The option that each event changes.
  late final Map<String, String> changes = {
    for (final MapEntry(key: name, :value) in _options.entries)
      if (value case {'event': final String event} when isHere(value as Json))
        event: name,
  };

  /// The events that carry a value, those of the entries too.
  late final Set<String> withValue = () {
    final events = <String>{};
    void visit(Object? options) {
      if (options is! Json) return;
      for (final option in options.values.cast<Json>()) {
        if (option['event'] case final String event) events.add(event);
        visit(option['fields']);
        if (option['entries'] case final Json kinds) {
          kinds.values.forEach(visit);
        }
      }
    }

    visit(_options);
    return events;
  }();

  /// Every role that the component can have.
  late final Set<String> roles = switch ((json['access']! as Json)['role']) {
    final String role => {role},
    final Json map => {
      for (final entries in map.values) ...(entries! as Json).values.cast(),
    },
    _ => const {},
  };
}

/// Whether a case or an option exists in Flutter.
bool isHere(Json one) =>
    (one['only'] as List<Object?>?)?.contains('flutter') ?? true;
