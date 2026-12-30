// The page of the gallery as a person uses it: its examples share one window, so no panel may stand in the way
// of another one.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/pages.dart';

import 'cases/contract.dart';
import 'sweeps/alone.dart';
import 'sweeps/leaks.dart';

Future<void> main() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final contracts = await loadContracts();

  Future<void> show(WidgetTester tester, String page) async {
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(1280, 720);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(PmGallery(page: page));
    await tester.pumpAndSettle();
  }

  Finder example(String name) => find.byKey(ValueKey('example-$name'));

  for (final page in galleryPages) {
    final contract = contracts[page.name];
    if (contract == null || !opens(contract)) continue;

    testWidgets('${page.name}: every example starts closed', (tester) async {
      await show(tester, page.name);
      expect(panelStack.panels, isEmpty);
      expect(find.byType(PanelBody), findsNothing);
    });
  }

  // Alone, for the pictures, the sweeps and the cases, they stay as design/gallery/ says.
  testWidgets('popover: alone it is open from the start', (tester) async {
    final page = galleryPages.firstWhere((page) => page.name == 'popover');
    for (final example in page.examples) {
      final alone = await Alone.show(tester, example);
      final isOpen = panelStack.panels.isNotEmpty;
      expect(isOpen, example.name != 'closed', reason: example.name);
      await alone.end();
    }
  });

  testWidgets('popover: the first press on any trigger opens its panel', (
    tester,
  ) async {
    await show(tester, 'popover');
    final page = galleryPages.firstWhere((page) => page.name == 'popover');
    for (final GalleryExample(:name) in page.examples) {
      final trigger = find.descendant(
        of: example(name),
        matching: find.byWidgetPredicate(
          (one) => one is PmButton && one.label == 'Settings',
        ),
      );
      await tester.ensureVisible(trigger);
      await tester.pumpAndSettle();
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      final panel = find.descendant(
        of: example(name),
        matching: find.byType(PanelBody),
      );
      expect(panel, findsOneWidget, reason: name);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(panelStack.panels, isEmpty);
    }
  });

  testWidgets('popover: near the lower edge the panel stands above its '
      'trigger', (tester) async {
    await show(tester, 'popover');
    final trigger = find.descendant(
      of: example('closed'),
      matching: find.byWidgetPredicate(
        (one) => one is PmButton && one.label == 'Settings',
      ),
    );
    final scroll = tester
        .state<ScrollableState>(find.byType(Scrollable).first)
        .position;
    scroll.jumpTo(scroll.pixels + tester.getCenter(trigger).dy - 676);
    await tester.pumpAndSettle();
    await tester.tap(trigger);
    await tester.pumpAndSettle();
    final panel = tester.getRect(find.byType(PanelBody));
    expect(panel.bottom, tester.getRect(trigger).top - 8);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.byType(PanelBody), findsNothing);
  });
}
