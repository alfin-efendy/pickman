// What the cases of design/components/card.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final card = find.byType(PmCard);

const content = SizedBox(key: ValueKey('content'), height: 40, width: 60);
const action = SizedBox(key: ValueKey('action'), height: 24, width: 40);
const footer = SizedBox(key: ValueKey('footer'), height: 20, width: 50);

void main() {
  Rect of(WidgetTester tester, String key) =>
      tester.getRect(find.byKey(ValueKey(key)));
  Rect text(WidgetTester tester, String text) =>
      tester.getRect(find.text(text));

  for (final width in [390.0, 1200.0]) {
    testWidgets('its padding is 16 in a window of $width, and it is as wide as '
        'its parent', (tester) async {
      sizeWindow(tester, Size(width, 800));
      await tester.pumpWidget(app(const PmCard(content: content)));
      final place = tester.getRect(card);
      expect(place.width, width);
      // Without title, description and action there is no header and no gap for it.
      expect(
        of(tester, 'content').topLeft,
        place.topLeft + const Offset(16, 16),
      );
      expect(place.height, 16 + 40 + 16);
    });
  }

  testWidgets('its parts stand below each other with 16 between them, and the '
      'description 2 below the title', (tester) async {
    await tester.pumpWidget(
      app(
        const PmCard(
          title: 'Title',
          description: 'Description',
          content: content,
          footer: footer,
        ),
      ),
    );
    final description = text(tester, 'Description');
    expect(description.top - text(tester, 'Title').bottom, 2);
    expect(of(tester, 'content').top - description.bottom, 16);
    expect(of(tester, 'footer').top - of(tester, 'content').bottom, 16);
    expect(tester.getRect(card).bottom - of(tester, 'footer').bottom, 16);
  });

  testWidgets('its action stands at the end of the header, centred beside the '
      'texts and 12 behind them', (tester) async {
    await tester.pumpWidget(
      app(
        const SizedBox(
          width: 300,
          child: PmCard(
            title: 'A title that is so long that it wraps beside the action',
            description: 'Description',
            action: action,
            content: content,
          ),
        ),
      ),
    );
    final place = tester.getRect(card);
    final own = of(tester, 'action');
    final title = tester.getRect(find.textContaining('A title'));
    expect(own.size, const Size(40, 24));
    expect(own.right, place.right - 16);
    expect(title.height, greaterThan(24), reason: 'it wraps');
    expect(title.right, lessThanOrEqualTo(own.left - 12));
    // All the room that the action leaves is there for the texts.
    expect(
      tester
          .renderObject<RenderBox>(find.textContaining('A title'))
          .constraints
          .maxWidth,
      300 - 32 - 40 - 12,
    );
    expect(own.center.dy, (title.top + text(tester, 'Description').bottom) / 2);
  });

  testWidgets(
    'it follows an action, a content and a footer that become smaller '
    'again',
    (tester) async {
      Widget show(Size size) {
        final box = SizedBox.fromSize(size: size);
        return app(
          PmCard(title: 'Title', action: box, content: box, footer: box),
        );
      }

      await tester.pumpWidget(show(const Size(60, 30)));
      final small = tester.getRect(card);
      double room() => tester
          .renderObject<RenderBox>(find.text('Title'))
          .constraints
          .maxWidth;
      final free = room();
      await tester.pumpWidget(show(const Size(200, 90)));
      expect(tester.getSize(card).height, small.height + 3 * 60);
      expect(room(), free - 140);
      await tester.pumpWidget(show(const Size(60, 30)));
      expect(tester.getRect(card), small);
      expect(room(), free);
      expect(tester.hasRunningAnimations, isFalse);
    },
  );

  testWidgets('a Button in its footer is as wide as its label', (tester) async {
    Future<double> width(Widget child) async {
      await tester.pumpWidget(app(child));
      return tester.getSize(find.byType(PmButton)).width;
    }

    const button = PmButton(label: 'Save');
    final own = await width(button);
    expect(await width(const PmCard(content: content, footer: button)), own);
    expect(await width(const PmCard(content: button)), own);
  });

  testWidgets('it looks like its variant', (tester) async {
    for (final (variant, fill, line) in [
      (PmCardVariant.outline, light.background, light.border),
      (PmCardVariant.muted, light.card, null),
    ]) {
      await tester.pumpWidget(app(PmCard(variant: variant, content: content)));
      await tester.pumpAndSettle();
      final drawn = drawnBy(card);
      expect(drawn.first.color, fill);
      expect(drawn.where((one) => one.width == 1).firstOrNull?.color, line);
      expect(drawn.first.shape.tlRadiusX, PmRadius.base.panel);
    }
  });

  testWidgets('its title is a heading of its level', (tester) async {
    final semantics = tester.ensureSemantics();
    for (final level in [2, 3]) {
      await tester.pumpWidget(
        app(PmCard(title: 'Title', level: level, content: content)),
      );
      final data = announcedAs(tester, 'Title');
      expect(data.headingLevel, level);
      expect(data.flagsCollection.isHeader, isTrue);
    }
    semantics.dispose();
  });
}
