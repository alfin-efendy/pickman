// The sweep for leaks: every page whose contract has the option `open` opens and closes 200 times. A new
// page is found by itself. It stands apart from the other sweeps, because it takes some seconds for each.
//
//     flutter test test/leaks_test.dart --name popover

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/pages.dart';

import 'cases/contract.dart';
import 'sweeps/leaks.dart';

Future<void> main() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final contracts = await loadContracts();

  // Without any test the run would count as failed.
  test('the gallery has pages', () => expect(galleryPages, isNotEmpty));

  for (final page in galleryPages) {
    final contract = contracts[page.name];
    if (contract == null || !opens(contract)) continue;
    testWidgets('${page.name} leaves nothing behind', (tester) async {
      final example = page.examples.elementAtOrNull(1);
      expect(example, isNotNull, reason: 'only a second example can be opened');
      expect(await leaksOf(tester, example!, contract: contract), isEmpty);
    });
  }
}
