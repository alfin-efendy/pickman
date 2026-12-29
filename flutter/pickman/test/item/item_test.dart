// What the cases of design/components/item.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

final item = find.byType(PmItem);

void main() {
  group('responsive', () {
    testWidgets('responsive stands in a column in a window of 390', (
      tester,
    ) async {
      tester.view
        ..physicalSize = const Size(390, 812)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      const control = SizedBox(width: 60, height: 32, key: Key('control'));
      await tester.pumpWidget(
        app(
          PmItem(
            title: 'Session',
            description: 'Active since 2 hours',
            orientation: PmItemOrientation.responsive,
            actions: const [control],
          ),
        ),
      );
      final titleRect = tester.getRect(find.text('Session'));
      final controlRect = tester.getRect(find.byKey(const Key('control')));
      // The control should stand below the title.
      expect(controlRect.top, greaterThan(titleRect.bottom - 1));
    });

    testWidgets('responsive stands in a column in a window of 1200', (
      tester,
    ) async {
      tester.view
        ..physicalSize = const Size(1200, 800)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      const control = SizedBox(width: 60, height: 32, key: Key('control'));
      await tester.pumpWidget(
        app(
          PmItem(
            title: 'Session',
            description: 'Active since 2 hours',
            orientation: PmItemOrientation.responsive,
            actions: const [control],
          ),
        ),
      );
      final titleRect = tester.getRect(find.text('Session'));
      final controlRect = tester.getRect(find.byKey(const Key('control')));
      // In Flutter, responsive always stands in a column.
      expect(controlRect.top, greaterThan(titleRect.bottom - 1));
    });
  });

  group('vertical with media and actions', () {
    testWidgets(
      'the media stay beside the text, and actions below both over the whole width',
      (tester) async {
        tester.view
          ..physicalSize = const Size(400, 800)
          ..devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        const media = SizedBox(width: 40, height: 40, key: Key('media'));
        const action = SizedBox(width: 60, height: 32, key: Key('action'));
        await tester.pumpWidget(
          app(
            SizedBox(
              width: 300,
              child: PmItem(
                title: 'Session',
                description: 'Active since 2 hours',
                orientation: PmItemOrientation.vertical,
                media: media,
                actions: const [action],
              ),
            ),
          ),
        );
        final mediaRect = tester.getRect(find.byKey(const Key('media')));
        final titleRect = tester.getRect(find.text('Session'));
        final actionRect = tester.getRect(find.byKey(const Key('action')));

        // Media is beside the text (same vertical range, media to the left).
        expect(mediaRect.right, lessThanOrEqualTo(titleRect.left + 1));
        // Actions are below both media and title.
        expect(actionRect.top, greaterThan(mediaRect.bottom - 1));
        expect(actionRect.top, greaterThan(titleRect.bottom - 1));
      },
    );
  });

  group('fills width', () {
    testWidgets('Item fills the width of its parent', (tester) async {
      tester.view
        ..physicalSize = const Size(400, 600)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        app(SizedBox(width: 280, child: PmItem(title: 'Session'))),
      );
      final itemRect = tester.getRect(item);
      expect(itemRect.width, closeTo(280, 0.5));
    });
  });
}
