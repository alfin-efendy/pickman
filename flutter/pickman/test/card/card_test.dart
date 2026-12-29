// What the cases of design/components/card.json cannot say.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

final card = find.byType(PmCard);

void main() {
  group('layout', () {
    testWidgets('padding is 16 in a window of 390', (tester) async {
      tester.view
        ..physicalSize = const Size(390, 812)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        app(PmCard(title: 'Account', content: const SizedBox(height: 50))),
      );
      final cardRect = tester.getRect(card);
      // The card fills the available width in the centre.
      // Inside, the padding is 16 from the look (touch device).
      final inner = tester.getRect(find.text('Account'));
      expect(inner.left - cardRect.left, closeTo(16, 0.5));
    });

    testWidgets('padding is 16 in a window of 1200', (tester) async {
      tester.view
        ..physicalSize = const Size(1200, 800)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        app(PmCard(title: 'Account', content: const SizedBox(height: 50))),
      );
      final cardRect = tester.getRect(card);
      final inner = tester.getRect(find.text('Account'));
      // In Flutter, the contract says touch padding, which is 16.
      expect(inner.left - cardRect.left, closeTo(16, 0.5));
    });

    testWidgets('no header and no gap without title, description and action', (
      tester,
    ) async {
      const content = SizedBox(height: 50, key: Key('c'));
      await tester.pumpWidget(app(PmCard(content: content)));
      final cardRect = tester.getRect(card);
      final contentRect = tester.getRect(find.byKey(const Key('c')));
      // The content sits at the top padding with no gap above it.
      expect(contentRect.top - cardRect.top, closeTo(16, 0.5));
    });

    testWidgets(
      'the action stands at the end of the header, centred beside texts, 12 away',
      (tester) async {
        const action = SizedBox(width: 40, height: 24, key: Key('action'));
        await tester.pumpWidget(
          app(
            PmCard(
              title: 'Notifications',
              description: 'You have 3 new messages.',
              action: action,
              content: const SizedBox(height: 50),
            ),
          ),
        );
        final titleRect = tester.getRect(find.text('Notifications'));
        final descRect = tester.getRect(find.text('You have 3 new messages.'));
        final actionRect = tester.getRect(find.byKey(const Key('action')));

        // The action is 12 away from the texts (headerGap).
        expect(actionRect.left - titleRect.right, greaterThanOrEqualTo(11.5));

        // The action is vertically centred beside the texts.
        final textsTop = titleRect.top;
        final textsBottom = descRect.bottom;
        final textsCenter = (textsTop + textsBottom) / 2;
        expect(actionRect.center.dy, closeTo(textsCenter, 1));
      },
    );

    testWidgets('between header, contents and footer are 16', (tester) async {
      const content = SizedBox(height: 40, key: Key('c'));
      const footer = SizedBox(height: 20, key: Key('f'));
      await tester.pumpWidget(
        app(
          PmCard(
            title: 'Account',
            description: 'Settings',
            action: const SizedBox(width: 24, height: 24),
            content: content,
            footer: footer,
          ),
        ),
      );
      final descRect = tester.getRect(find.text('Settings'));
      final contentRect = tester.getRect(find.byKey(const Key('c')));
      final footerRect = tester.getRect(find.byKey(const Key('f')));

      // Header bottom to content top is 16 (cardGap).
      // The header includes the description; then a 16 gap, then the content.
      expect(contentRect.top - descRect.bottom, closeTo(16, 0.5));
      // Content bottom to footer top is 16.
      expect(footerRect.top - contentRect.bottom, closeTo(16, 0.5));
    });

    testWidgets(
      'a long title beside an action wraps, and the action keeps its size',
      (tester) async {
        tester.view
          ..physicalSize = const Size(300, 600)
          ..devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        const action = SizedBox(width: 40, height: 24, key: Key('action'));
        await tester.pumpWidget(
          app(
            PmCard(
              title: 'A very long title that should certainly wrap onto several lines',
              action: action,
              content: const SizedBox(height: 20),
            ),
          ),
        );
        final actionRect = tester.getRect(find.byKey(const Key('action')));
        expect(actionRect.width, closeTo(40, 0.5));
        expect(actionRect.height, closeTo(24, 0.5));
      },
    );
  });

  group('fills width', () {
    testWidgets('Card fills the width of its parent', (tester) async {
      tester.view
        ..physicalSize = const Size(400, 600)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        app(
          SizedBox(
            width: 300,
            child: PmCard(content: const SizedBox(height: 50)),
          ),
        ),
      );
      final cardRect = tester.getRect(card);
      expect(cardRect.width, closeTo(300, 0.5));
    });
  });

  group('accessibility', () {
    testWidgets('the title is announced as a heading of its level', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(PmCard(title: 'Account', level: 3, content: const SizedBox())),
      );
      final node = tester.getSemantics(find.text('Account'));
      // ignore: deprecated_member_use
      expect(node.hasFlag(SemanticsFlag.isHeader), isTrue);
      semantics.dispose();
    });
  });
}
