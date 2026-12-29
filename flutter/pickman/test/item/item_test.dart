// What the cases of design/components/item.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final item = find.byType(PmItem);

const media = SizedBox(key: ValueKey('media'), width: 40, height: 60);
const action = SizedBox(key: ValueKey('action'), width: 60, height: 32);
const other = SizedBox(key: ValueKey('other'), width: 30, height: 32);

void main() {
  Rect of(WidgetTester tester, String key) =>
      tester.getRect(find.byKey(ValueKey(key)));
  Rect text(WidgetTester tester, String text) =>
      tester.getRect(find.text(text));

  Widget show(
    PmItemOrientation orientation, {
    PmItemVariant variant = PmItemVariant.ghost,
    List<Widget> actions = const [action],
  }) => app(
    PmItem(
      title: 'Title',
      description: 'Description',
      orientation: orientation,
      variant: variant,
      media: media,
      actions: actions,
    ),
  );

  testWidgets('in a row everything is centred with 16 between, and the texts '
      'take the room that is left', (tester) async {
    await tester.pumpWidget(show(PmItemOrientation.horizontal));
    final place = tester.getRect(item);
    expect(place.size, const Size(800, 60));
    expect(of(tester, 'media').left, place.left);
    expect(text(tester, 'Title').left, of(tester, 'media').right + 16);
    expect(of(tester, 'action').right, place.right);
    expect(of(tester, 'action').center.dy, place.center.dy);
    expect(of(tester, 'media').center.dy, place.center.dy);
    final (title, description) = (
      text(tester, 'Title'),
      text(tester, 'Description'),
    );
    expect((title.top + description.bottom) / 2, place.center.dy);
    expect(description.top - title.bottom, 2);
    expect(
      tester.renderObject<RenderBox>(find.text('Title')).constraints.maxWidth,
      800 - 40 - 16 - 16 - 60,
    );
  });

  for (final (orientation, width) in [
    (PmItemOrientation.vertical, 390.0),
    (PmItemOrientation.vertical, 1200.0),
    (PmItemOrientation.responsive, 390.0),
    (PmItemOrientation.responsive, 1200.0),
  ]) {
    testWidgets('${orientation.name} stands in a column in a window of '
        '$width', (tester) async {
      sizeWindow(tester, Size(width, 800));
      await tester.pumpWidget(show(orientation));
      final place = tester.getRect(item);
      // The media stay beside the texts, and the actions stand 8 below both.
      expect(of(tester, 'media').topLeft, place.topLeft);
      expect(text(tester, 'Title').left, of(tester, 'media').right + 16);
      expect(of(tester, 'action').top, of(tester, 'media').bottom + 8);
      expect(of(tester, 'action').left, place.left);
      expect(place.width, width);
      expect(place.height, 60 + 8 + 32);
    });
  }

  testWidgets('in a column a control that takes all the width has it', (
    tester,
  ) async {
    await tester.pumpWidget(
      show(
        PmItemOrientation.responsive,
        actions: const [
          PmToggleGroup(
            label: 'Theme',
            stretch: true,
            items: [
              PmToggleGroupItem(value: 'light', label: 'Light'),
              PmToggleGroupItem(value: 'dark', label: 'Dark'),
            ],
          ),
        ],
      ),
    );
    expect(tester.takeException(), isNull);
    expect(tester.getSize(find.byType(PmToggleGroup)).width, 800);
  });

  for (final orientation in PmItemOrientation.values) {
    testWidgets('${orientation.name}, it follows media and actions that become '
        'smaller again', (tester) async {
      Widget show(double width, double height) {
        final box = SizedBox(width: width, height: height);
        return app(
          PmItem(
            title: 'Title',
            orientation: orientation,
            media: box,
            actions: [box],
          ),
        );
      }

      double room() => tester
          .renderObject<RenderBox>(find.text('Title'))
          .constraints
          .maxWidth;
      await tester.pumpWidget(show(40, 30));
      final small = tester.getRect(item);
      final free = room();
      await tester.pumpWidget(show(100, 90));
      expect(tester.getSize(item).height, greaterThan(small.height));
      expect(room(), lessThan(free));
      await tester.pumpWidget(show(40, 30));
      expect(tester.getRect(item), small);
      expect(room(), free);
      expect(tester.hasRunningAnimations, isFalse);
    });
  }

  testWidgets('two actions stand beside each other and do not touch', (
    tester,
  ) async {
    for (final orientation in [
      PmItemOrientation.horizontal,
      PmItemOrientation.vertical,
    ]) {
      await tester.pumpWidget(
        show(orientation, actions: const [action, other]),
      );
      final (one, two) = (of(tester, 'action'), of(tester, 'other'));
      expect(two.left - one.right, 8);
      expect(two.center.dy, one.center.dy);
    }
  });

  testWidgets('it looks like its variant', (tester) async {
    for (final (variant, padding, fill, line) in [
      (PmItemVariant.ghost, 0, null, null),
      (PmItemVariant.outline, 16, null, light.border),
      (PmItemVariant.muted, 16, light.card, null),
    ]) {
      await tester.pumpWidget(
        show(PmItemOrientation.horizontal, variant: variant),
      );
      await tester.pumpAndSettle();
      expect(of(tester, 'media').left, padding);
      expect(tester.getSize(item).height, 60 + 2 * padding);
      expect(fillOf(item), fill);
      expect(
        drawnBy(item).where((one) => one.width == 1).firstOrNull?.color,
        line,
      );
    }
  });

  testWidgets('without media and actions there is only the text', (
    tester,
  ) async {
    await tester.pumpWidget(app(const PmItem(title: 'Title')));
    expect(tester.getSize(item), Size(800, text(tester, 'Title').height));
    expect(text(tester, 'Title').left, 0);
  });
}
