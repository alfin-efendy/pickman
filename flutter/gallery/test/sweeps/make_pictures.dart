// Writes the pictures of the gallery. It is no test, so `flutter test` alone does not start it:
// tools/pictures/flutter.ts does, for `bun run pictures flutter`, and says in its environment what to
// make: PICTURES_FOLDER, PICTURES_SCALE and PICTURES_PAGES, whose names a comma separates.

import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import 'picture.dart';

Future<void> main() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final contracts = await loadContracts();
  final {
    'PICTURES_FOLDER': String folder,
    'PICTURES_SCALE': String scale,
    'PICTURES_PAGES': String names,
  } = Platform.environment;
  final asked = names.split(',').where((name) => name != '').toSet();

  // Without any test the run would count as failed, and a page that the gallery does not have is
  // answered with no picture.
  test('the gallery has pages', () => expect(galleryPages, isNotEmpty));

  for (final page in galleryPages) {
    if (asked.isNotEmpty && !asked.contains(page.name)) continue;
    for (final example in page.examples) {
      for (final mode in const [PmMode.light, PmMode.dark]) {
        testWidgets('${page.name}, ${example.name}, ${mode.name}', (
          tester,
        ) async {
          final picture = await pictureOf(
            tester,
            example,
            contract: contracts[page.name],
            mode: mode,
            scale: double.parse(scale),
          );
          File('$folder/${page.name}/${example.name}.${mode.name}.png')
            ..createSync(recursive: true)
            ..writeAsBytesSync(picture);
        });
      }
    }
  }
}
