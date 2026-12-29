// The pages of the components, made from their examples in design/gallery/.

import 'dart:convert';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/pages.dart';
import 'package:pickman_gallery/pages/components.dart';

/// An example on the open page.
Finder example(String name) => find.byKey(ValueKey('example-$name'));

/// Says what it is given, and fires an event with a new value when it is pressed.
Widget says(Map<String, Object?> options, Emit emit) => GestureDetector(
  onTap: () => emit('onCountChange', [(options['count'] as int? ?? 0) + 1]),
  child: Builder(
    builder: (context) => Text(
      '$options at ${MediaQuery.textScalerOf(context).scale(10).round()}',
    ),
  ),
);

/// A page of a trial component, with nothing of the gallery around it.
Future<void> open(
  WidgetTester tester,
  GalleryPage page, {
  double textScale = 1,
}) => tester.pumpWidget(
  PmTheme(
    child: Directionality(
      textDirection: TextDirection.ltr,
      child: MediaQuery(
        data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
        child: Column(
          children: [
            for (final example in page.examples)
              KeyedSubtree(
                key: ValueKey('example-${example.name}'),
                child: Builder(builder: example.build),
              ),
          ],
        ),
      ),
    ),
  ),
);

void main() {
  testWidgets(
    'the first example of a page holds no component that its fixtures '
    'do not name',
    (tester) async {
      Map<String, Object?> read(String path) =>
          jsonDecode(File('../../design/$path').readAsStringSync())
              as Map<String, Object?>;
      final contracts = [
        for (final file in Directory('../../design/components').listSync())
          read('components/${file.uri.pathSegments.last}'),
      ];
      final names = {for (final contract in contracts) contract['name']};
      for (final page in componentPages) {
        final contract = read('components/${page.name}.json');
        final fixtures = contract['fixtures'] as Map<String, Object?>? ?? {};
        final allowed = {
          contract['name'],
          for (final fixture in fixtures.values.cast<Map<String, Object?>>())
            ...(fixture['uses']! as Map<String, Object?>).values,
        };
        await open(tester, GalleryPage(page.name, [page.examples.first]));
        final held = {
          for (final widget in tester.allWidgets)
            if ('${widget.runtimeType}' case final type
                when type.startsWith('Pm') && names.contains(type.substring(2)))
              type.substring(2),
        };
        expect(held, contains(contract['name']));
        expect(allowed, containsAll(held), reason: page.name);
        await tester.pumpWidget(const SizedBox.shrink());
      }
    },
  );

  testWidgets(
    'the page spinner shows every example of its file under its name',
    (tester) async {
      final file = jsonDecode(
        File('../../design/gallery/spinner.json').readAsStringSync(),
      ) as Map<String, Object?>;
      final examples = (file['examples']! as List<Object?>)
          .cast<Map<String, Object?>>();
      expect(examples, isNotEmpty);
      await tester.pumpWidget(const PmGallery(page: 'spinner'));
      expect(find.text('Spinner'), findsOneWidget);
      for (final one in examples) {
        final name = one['name']! as String;
        final given = one['with'] as Map<String, Object?>? ?? const {};
        expect(
          find.descendant(of: example(name), matching: find.text(name)),
          findsOneWidget,
        );
        final spinner = find.descendant(
          of: example(name),
          matching: find.byType(PmSpinner),
        );
        final shown = tester.widget<PmSpinner>(spinner);
        expect(
          (shown.size.name, shown.label),
          (given['size'] ?? 'md', given['label']),
        );
        final box = tester.getSize(spinner);
        expect(box.width, box.height, reason: 'the page does not stretch it');
      }
      final page = galleryPages.singleWhere((page) => page.name == 'spinner');
      expect(
        page.examples.map((example) => example.moves),
        everyElement(isTrue),
      );
    },
  );

  group('a page of a component', () {
    final component = MountedComponent(
      mount: says,
      example: (context) => const Text('by hand'),
      fixtures: {
        'beside': (options, emit) =>
            Row(children: [const Text('beside'), says(options, emit)]),
      },
    );

    testWidgets('shows the first example by hand and mounts the others', (
      tester,
    ) async {
      await open(
        tester,
        componentPage('trial', component, const [
          {
            'name': 'first',
            'with': {'count': 1},
          },
          {
            'name': 'second',
            'with': {'count': 2},
          },
          {'name': 'third', 'fixture': 'beside'},
          {'name': 'fourth', 'textScale': 2},
        ]),
      );
      for (final (name, text) in const [
        ('first', 'by hand'),
        ('second', '{count: 2} at 10'),
        ('third', 'beside'),
        ('third', '{} at 10'),
        ('fourth', '{} at 20'),
      ]) {
        expect(
          find.descendant(of: example(name), matching: find.text(text)),
          findsOneWidget,
          reason: name,
        );
      }
    });

    testWidgets('does not make a text smaller than the user has set it', (
      tester,
    ) async {
      await open(
        tester,
        componentPage('trial', component, const [
          {'name': 'first'},
          {'name': 'smaller', 'textScale': 1.5},
          {'name': 'larger', 'textScale': 3},
        ]),
        textScale: 2,
      );
      expect(find.text('{} at 20'), findsOneWidget);
      expect(find.text('{} at 30'), findsOneWidget);
    });

    testWidgets('shows a text smaller where the example asks for it', (
      tester,
    ) async {
      final page = componentPage('trial', component, const [
        {'name': 'first'},
        {'name': 'small', 'textScale': 0.8},
      ]);
      await open(tester, page);
      expect(find.text('{} at 8'), findsOneWidget);
      // A size that the user has set comes first.
      for (final (textScale, text) in [(0.9, '{} at 9'), (2.0, '{} at 20')]) {
        await open(tester, page, textScale: textScale);
        expect(find.text(text), findsOneWidget);
      }
    });

    testWidgets('gives a value that the component changes back to it', (
      tester,
    ) async {
      await open(
        tester,
        componentPage(
          'trial',
          component,
          const [
            {'name': 'first'},
            {
              'name': 'second',
              'with': {'count': 2, 'label': 'Rows'},
            },
          ],
          changes: const {'onCountChange': 'count'},
        ),
      );
      await tester.tap(find.text('{count: 2, label: Rows} at 10'));
      await tester.pump();
      expect(find.text('{count: [3], label: Rows} at 10'), findsOneWidget);
    });
  });
}
