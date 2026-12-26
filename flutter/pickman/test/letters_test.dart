import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/letters.dart';

void main() {
  final file = File('../../design/vectors/letters.json');
  final vectors = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;

  group('fold gives the text of design/vectors/letters.json:', () {
    for (final one
        in (vectors['cases'] as List<dynamic>).cast<Map<String, dynamic>>()) {
      test(
        one['name'],
        () => expect(fold(one['text'] as String), one['folded']),
      );
    }
  });
}
