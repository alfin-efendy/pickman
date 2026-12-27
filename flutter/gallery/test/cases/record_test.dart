import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'record.dart';

void main() {
  late Directory folder;
  setUp(() => folder = Directory.systemTemp.createTempSync('pickman-cases-'));
  tearDown(() => folder.deleteSync(recursive: true));

  Object? written(CaseRecord record) {
    record.write();
    return jsonDecode(
      File('${folder.path}/${record.component}.json').readAsStringSync(),
    );
  }

  test('lists each case as passed, failed or left out, with the reason', () {
    final record = CaseRecord('dropdown-menu', folder: folder.path)
      ..failed('opens', 'it did not come to its end')
      ..passed('opens')
      ..failed('closes', 'focus: expected control, found nothing')
      ..leftOut('opens on hover', only: ['web', 'egui']);
    expect(written(record), {
      'component': 'dropdown-menu',
      'platform': 'flutter',
      'cases': [
        {'name': 'opens', 'result': 'passed'},
        {
          'name': 'closes',
          'result': 'failed',
          'reason': 'focus: expected control, found nothing',
        },
        {
          'name': 'opens on hover',
          'result': 'left out',
          'reason': 'only on web and egui',
        },
      ],
    });
  });

  test('takes the place of what a run before wrote', () {
    CaseRecord('switch', folder: folder.path)
      ..passed('turns on')
      ..write();
    final record = CaseRecord('switch', folder: folder.path)
      ..passed('turns off');
    expect(written(record), {
      'component': 'switch',
      'platform': 'flutter',
      'cases': [
        {'name': 'turns off', 'result': 'passed'},
      ],
    });
  });
}
