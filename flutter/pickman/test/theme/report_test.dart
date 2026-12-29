import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/theme/report.dart';

void main() {
  late List<String?> lines;
  final print = debugPrint;

  setUp(() {
    forgetReports();
    lines = [];
    debugPrint = (message, {wrapWidth}) => lines.add(message);
  });
  tearDown(() => debugPrint = print);

  test('writes one line that starts with pickman: and names the place', () {
    report('PmSelect.value', 'There is no option\n"blue".');
    expect(lines, ['pickman: PmSelect.value: There is no option "blue".']);
  });

  test('writes once for each place', () {
    report('PmSelect.value', 'one');
    report('PmSelect.value', 'two');
    report('PmTabs.value', 'three');
    expect(lines, [
      'pickman: PmSelect.value: one',
      'pickman: PmTabs.value: three',
    ]);
  });

  test('never throws, not even when the console does', () {
    var asked = 0;
    debugPrint = (message, {wrapWidth}) {
      asked++;
      throw StateError('no console');
    };
    expect(() => report('PmSelect.value', 'one'), returnsNormally);
    expect(asked, 1);
  });
}
