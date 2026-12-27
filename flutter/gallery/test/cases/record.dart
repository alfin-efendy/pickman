import 'dart:convert';
import 'dart:io';

/// What became of each case of one component in this run. `bun run check` and the tools read it in
/// `build/cases/flutter/<component>.json`, which the next run writes anew.
class CaseRecord {
  CaseRecord(this.component, {this.folder = '../../build/cases/flutter'});

  /// The name of its files, such as `dropdown-menu`.
  final String component;

  /// Seen from `flutter/gallery`, where `flutter test` runs.
  final String folder;

  final _cases = <String, Map<String, String>>{};

  void passed(String name) => _take(name, 'passed');

  void failed(String name, String reason) => _take(name, 'failed', reason);

  void leftOut(String name, {required List<String> only}) =>
      _take(name, 'left out', 'only on ${only.join(' and ')}');

  void _take(String name, String result, [String? reason]) =>
      _cases[name] = {'name': name, 'result': result, 'reason': ?reason};

  void write() => File('$folder/$component.json')
    ..createSync(recursive: true)
    ..writeAsStringSync(
      '${const JsonEncoder.withIndent('  ').convert({'component': component, 'platform': 'flutter', 'cases': _cases.values.toList()})}\n',
    );
}
