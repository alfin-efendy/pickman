// Every case of every contract that is built in Flutter, straight from the file.
//
//     flutter test test/cases_test.dart --name Button      the cases of one component
//     flutter test integration_test                        the same on a device, in real time

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/mounts.g.dart';

import 'cases/contract.dart';
import 'cases/record.dart';
import 'cases/runner.dart';

Future<void> main() async {
  final binding = TestWidgetsFlutterBinding.ensureInitialized();
  final contracts = await loadContracts();

  test('the contracts are in the assets, and one of them is built', () {
    expect(contracts.values.where((contract) => contract.isBuilt), isNotEmpty);
  });

  for (final MapEntry(key: file, value: contract) in contracts.entries) {
    if (!contract.isBuilt) continue;
    group(contract.name, () {
      final record = CaseRecord(file);
      for (final one in contract.cases) {
        final name = one['it']! as String;
        if (!isHere(one)) {
          record.leftOut(name, only: (one['only']! as List).cast());
          continue;
        }
        testWidgets(name, (tester) async {
          // It counts as failed until it has come to its end.
          record.failed(name, 'it did not come to its end');
          final faults = await runCase(
            tester,
            contract: contract,
            component: mountedComponents[file]!,
            one: one,
          );
          if (faults.isEmpty) return record.passed(name);
          record.failed(name, faults.join('; '));
          fail(faults.join('\n'));
        });
      }
      // A device has no repository to write into.
      if (binding is AutomatedTestWidgetsFlutterBinding) {
        tearDownAll(record.write);
      }
    });
  }
}
