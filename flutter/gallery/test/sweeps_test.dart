// Three rules that every example of every page keeps: it rests, it grows with the text, and a finger
// finds its controls. A new page is found by itself, and so is a new example.
//
//     flutter test test/sweeps_test.dart --name "spinner,"      the examples of one page
//
// The fourth sweep pictures them all: `bun run pictures flutter`.

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/frame.dart';
import 'package:pickman_gallery/pages.dart';

import 'cases/contract.dart';
import 'sweeps/press.dart';
import 'sweeps/rest.dart';
import 'sweeps/text.dart';

/// What the gallery puts around its pages: the list of them all, and the switches above each.
final _around = GalleryPage('gallery', [
  GalleryExample('list', (_) => const PageList()),
  GalleryExample('switches', (_) => PageFrame(const GalleryPage('empty', []))),
]);

Future<void> main() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final contracts = await loadContracts();

  for (final page in [_around, ...galleryPages]) {
    final contract = contracts[page.name];
    for (final example in page.examples) {
      final name = '${page.name}, ${example.name}';

      if (!example.moves) {
        testWidgets('$name rests', (tester) async {
          expect(await unrestOf(tester, example, contract: contract), isEmpty);
        });
      }

      testWidgets('$name has room for text at 200%', (tester) async {
        expect(await cutsOf(tester, example, contract: contract), isEmpty);
      });

      testWidgets('$name has press areas of 48 by 48, and none overlaps', (
        tester,
      ) async {
        expect(
          await smallPressesOf(tester, example, contract: contract),
          isEmpty,
        );
      });
    }
  }
}
