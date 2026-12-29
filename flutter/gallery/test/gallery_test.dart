// The frame of the gallery and its two first pages, opened by name as the command line opens them.

import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/pages.dart';
import 'package:pickman_gallery/pages/motion.dart';
import 'package:pickman_gallery/pages/tokens.dart';

import 'sweeps/alone.dart';

const violet = Color(0xFF7C4DFF);

/// Opens the gallery in a window of this size, with the names that `bun run gallery` hands on.
Future<void> open(
  WidgetTester tester, {
  String page = '',
  String mode = '',
  String accent = '',
  String motion = '',
  Size window = const Size(1280, 720),
  double textScale = 1,
}) async {
  tester.view
    ..physicalSize = window
    ..devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await tester.pumpWidget(
    PmGallery(page: page, mode: mode, accent: accent, motion: motion),
  );
}

/// The example of this name on the open page.
Finder example(String name) => find.byKey(ValueKey('example-$name'));

/// A text that says exactly this, inside an example.
Finder inside(String name, String text) =>
    find.descendant(of: example(name), matching: find.text(text));

/// The choice of this name in a switch, such as "Dark" in "Mode".
Finder choice(String group, String name) => find.descendant(
  of: find.byKey(ValueKey('switch-$group')),
  matching: find.text(name),
);

PmThemeData themeOf(WidgetTester tester, Finder finder) =>
    PmTheme.of(tester.element(finder.first));

/// The names of the tokens below [group], as Dart writes them: `fill` in `primary` is `primaryFill`.
List<String> tokenNames(String file, String group) {
  final tokens = jsonDecode(
    File('../../design/tokens/$file.tokens.json').readAsStringSync(),
  ) as Map<String, Object?>;
  Iterable<List<String>> walk(Object? node, List<String> path) sync* {
    if (node is! Map<String, Object?>) return;
    if (node.containsKey(r'$value')) yield path;
    for (final MapEntry(:key, :value) in node.entries) {
      if (!key.startsWith(r'$')) yield* walk(value, [...path, key]);
    }
  }

  final start = group
      .split('.')
      .fold<Object?>(tokens, (node, key) => (node! as Map)[key]);
  String capital(String word) => word[0].toUpperCase() + word.substring(1);
  return [
    for (final [first, ...rest] in walk(start, const []))
      [first, ...rest.map(capital)].join(),
  ];
}

/// The names of all colours: those of the tokens, the eight that the accent rule makes from each fill,
/// and the one that it makes for selected text.
List<String> colorNames() => [
  for (final name in tokenNames('light', 'color'))
    if (name.endsWith('Fill'))
      for (final role in const [
        'Fill',
        'On',
        'Hover',
        'Pressed',
        'Tint',
        'TintHover',
        'Text',
        'Outline',
      ])
        name.replaceFirst('Fill', role)
    else
      name,
  'selection',
];

/// How far each dot of an example stands from the left edge.
List<double> dots(WidgetTester tester, String name) => [
  for (final dot
      in find
          .descendant(
            of: example(name),
            matching: find.byKey(const ValueKey('dot')),
          )
          .evaluate())
    (dot.renderObject! as RenderBox).localToGlobal(Offset.zero).dx,
];

void main() {
  group('the page tokens', () {
    testWidgets(
      'opens by name in the mode and the accent that were asked for',
      (tester) async {
        await open(tester, page: 'tokens', mode: 'dark', accent: 'violet');
        final theme = themeOf(tester, example('colors'));
        expect(theme.mode, Brightness.dark);
        expect(theme.colors.primaryFill, violet);
        for (final (name, color) in [
          ('primaryFill', violet),
          ('card', PmColors.dark.card),
          ('selection', const Color(0x407C4DFF)),
        ]) {
          expect(
            find.byKey(ValueKey('swatch-$name')),
            paints..rrect(color: color),
            reason: name,
          );
        }
      },
    );

    testWidgets('shows every token in one of its examples', (tester) async {
      await open(tester, page: 'tokens');
      final missing = [
        for (final (where, names) in [
          ('colors', colorNames()),
          ('text', tokenNames('base', 'text.family').map((n) => 'family$n')),
          for (final group in ['space', 'radius', 'control', 'breakpoint'])
            ('sizes', tokenNames('base', group)),
          ('sizes', tokenNames('base', 'opacity')),
          (
            'sizes',
            tokenNames('base', 'motion.duration').map((n) => 'duration$n'),
          ),
          ('shadows', tokenNames('base', 'shadow')),
          ('icons', PmIcons.all.keys),
        ])
          for (final name in names)
            if (find
                .descendant(
                  of: example(where),
                  matching: find.byWidgetPredicate(
                    (widget) =>
                        widget is Text &&
                        widget.data?.toLowerCase() == name.toLowerCase(),
                  ),
                )
                .evaluate()
                .isEmpty)
              '$where: $name',
      ];
      expect(missing, isEmpty);
      expect(colorNames(), hasLength(44));
    });

    testWidgets('shows the ten text styles with their numbers', (tester) async {
      await open(tester, page: 'tokens');
      for (final (name, numbers) in const [
        ('display', '48 on 48, weight 600, tracking -0.025'),
        ('title', '30 on 36, weight 500, tracking -0.025'),
        ('heading', '20 on 28, weight 500, tracking -0.025'),
        ('subheading', '16 on 24, weight 500'),
        ('body', '14 on 20, weight 400'),
        ('label', '14 on 20, weight 500'),
        ('caption', '12 on 16, weight 400'),
        ('captionStrong', '12 on 16, weight 500'),
        ('micro', '11 on 16, weight 500'),
        ('code', '13 on 20, weight 400'),
      ]) {
        expect(inside('text', '$name: $numbers'), findsOneWidget);
      }
    });

    testWidgets('draws the 14 icons', (tester) async {
      await open(tester, page: 'tokens');
      final icons = find.descendant(
        of: example('icons'),
        matching: find.byType(PmIcon),
      );
      expect(tester.widgetList<PmIcon>(icons).map((icon) => icon.icon), [
        ...PmIcons.all.values,
      ]);
    });

    /// The longest line and the height of the sample of each text style.
    Map<String, Size> samples(WidgetTester tester) => {
      for (final name in textStyleNames)
        name: switch (tester.renderObject<RenderParagraph>(
          find.descendant(
            of: find.byKey(ValueKey('style-$name')),
            matching: find.byType(RichText),
          ),
        )) {
          final paragraph => Size(
            paragraph.getMaxIntrinsicWidth(double.infinity),
            paragraph.getMaxIntrinsicHeight(double.infinity),
          ),
        },
    };

    testWidgets('at a text scale of 2 every text style is twice as large', (
      tester,
    ) async {
      await open(tester, page: 'tokens');
      final plain = samples(tester);
      expect(plain, hasLength(10));
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      await tester.pump();
      final large = samples(tester);
      for (final MapEntry(key: name, value: size) in plain.entries) {
        expect(large[name]!.height, size.height * 2, reason: name);
        expect(
          large[name]!.width,
          closeTo(size.width * 2, 2),
          reason: '$name, with its tracking',
        );
      }
    });

    testWidgets('another family for sans reaches every style but code', (
      tester,
    ) async {
      final text = galleryPages
          .singleWhere((page) => page.name == 'tokens')
          .examples
          .singleWhere((example) => example.name == 'text');
      Future<Map<String, Size>> shown(PmFonts fonts) async {
        await tester.pumpWidget(
          PmTheme(
            fonts: fonts,
            child: Directionality(
              textDirection: TextDirection.ltr,
              child: SingleChildScrollView(child: Builder(builder: text.build)),
            ),
          ),
        );
        return samples(tester);
      }

      final inter = await shown(const PmFonts());
      final other = await shown(
        const PmFonts(sans: 'packages/pickman/JetBrains Mono'),
      );
      expect(
        [
          for (final name in textStyleNames)
            if (other[name] != inter[name]) name,
        ],
        [...textStyleNames.where((name) => name != 'code')],
      );
    });
  });

  group('the page motion', () {
    testWidgets('shows the seven springs and the three curves in motion', (
      tester,
    ) async {
      await open(tester, page: 'motion');
      for (final name in tokenNames('base', 'motion.curve')) {
        expect(inside('curves', name), findsOneWidget);
      }
      const springs = [
        'press',
        'swap',
        'glide',
        'pill',
        'unroll',
        'panel',
        'sheet',
      ];
      for (final name in springs) {
        expect(inside('springs', name), findsOneWidget);
      }
      final [springsAtStart, curvesAtStart] = [
        dots(tester, 'springs'),
        dots(tester, 'curves'),
      ];
      expect((springsAtStart.length, curvesAtStart.length), (7, 3));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      final [springsLater, curvesLater] = [
        dots(tester, 'springs'),
        dots(tester, 'curves'),
      ];
      for (var index = 0; index < 7; index++) {
        expect(springsLater[index], greaterThan(springsAtStart[index]));
      }
      expect(
        springsLater.toSet(),
        hasLength(7),
        reason: 'each has its own way',
      );
      for (var index = 0; index < 3; index++) {
        expect(curvesLater[index], greaterThan(curvesAtStart[index]));
      }
    });

    testWidgets('moves for ever', (tester) async {
      await open(tester, page: 'motion');
      final seen = <double>{};
      for (var second = 0; second < 12; second++) {
        await tester.pump(const Duration(milliseconds: 1000));
        await tester.pump(const Duration(milliseconds: 40));
        seen.add(dots(tester, 'springs').first);
      }
      final way = seen.reduce((a, b) => a < b ? a : b);
      expect(seen.last, isNot(seen.elementAt(seen.length - 2)));
      expect(seen.any((x) => x > way + 100), isTrue, reason: 'there and back');
    });

    testWidgets('rests while motion is reduced', (tester) async {
      await open(tester, page: 'motion');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      await tester.tap(choice('Reduced motion', 'On'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      final resting = [...dots(tester, 'springs'), ...dots(tester, 'curves')];
      expect(tester.binding.hasScheduledFrame, isFalse);
      await tester.pump(const Duration(seconds: 5));
      expect([...dots(tester, 'springs'), ...dots(tester, 'curves')], resting);
      expect(tester.binding.hasScheduledFrame, isFalse);

      await tester.tap(choice('Reduced motion', 'System'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 300));
      expect(dots(tester, 'curves'), isNot(resting.sublist(7)));
    });
  });

  group('the list of all pages', () {
    testWidgets('opens without a name, and leads to each page and back', (
      tester,
    ) async {
      await open(tester);
      for (final title in ['Tokens', 'Motion']) {
        await tester.tap(find.text(title));
        await tester.pump();
        await tester.pump();
        expect(find.text('All pages'), findsOneWidget);
        expect(
          find.byKey(ValueKey('page-${title.toLowerCase()}')),
          findsOneWidget,
        );
        await tester.tap(find.text('All pages'));
        await tester.pump();
        await tester.pump();
        expect(find.text('All pages'), findsNothing);
      }
    });

    testWidgets('stands behind a page that was opened by name', (tester) async {
      await open(tester, page: 'tokens');
      await tester.binding.handlePopRoute();
      await tester.pump();
      await tester.pump();
      expect(find.text('Motion'), findsOneWidget);
      expect(example('colors'), findsNothing);
    });

    testWidgets('opens for a name that no page has, and says so', (
      tester,
    ) async {
      await open(tester, page: 'tokenz');
      expect(find.text('There is no page called tokenz.'), findsOneWidget);
      expect(find.text('Tokens'), findsOneWidget);
    });

    testWidgets('each page and each example has a name of its own', (
      tester,
    ) async {
      // The pages of the components have their own test, components_test.dart.
      expect(galleryPages.map((page) => page.name), [
        'tokens',
        'motion',
        ...mountedComponents.keys,
      ]);
      expect(
        {
          for (final page in galleryPages.take(2))
            page.name: [
              for (final example in page.examples)
                (example.name, example.moves),
            ],
        },
        {
          'tokens': [
            ('colors', false),
            ('text', false),
            ('signs', false),
            ('sizes', false),
            ('shadows', false),
            ('icons', false),
          ],
          'motion': [('springs', true), ('curves', true)],
        },
      );
    });
  });

  group('the three switches', () {
    for (final page in ['', 'tokens', 'motion']) {
      testWidgets(
        'change ${page == '' ? 'the list' : 'the page $page'} at once',
        (tester) async {
          await open(tester, page: page);
          final anywhere = find.byKey(const ValueKey('switch-Mode'));
          expect(themeOf(tester, anywhere).mode, Brightness.light);

          await tester.tap(choice('Mode', 'Dark'));
          await tester.pump();
          expect(themeOf(tester, anywhere).mode, Brightness.dark);
          await tester.tap(choice('Accent', 'Violet'));
          await tester.pump();
          expect(themeOf(tester, anywhere).colors.primaryFill, violet);
          await tester.tap(choice('Reduced motion', 'On'));
          await tester.pump();
          expect(themeOf(tester, anywhere).reduced, isTrue);

          await tester.tap(choice('Accent', 'Black and white'));
          await tester.pump();
          expect(themeOf(tester, anywhere).colors, same(PmColors.dark));
          await tester.pump(const Duration(seconds: 1));
        },
      );
    }

    testWidgets('are set by the names of the command line', (tester) async {
      await open(tester, mode: 'dark', accent: 'amber', motion: 'reduced');
      final theme = themeOf(tester, find.byKey(const ValueKey('switch-Mode')));
      expect(theme.mode, Brightness.dark);
      expect(theme.colors.primaryFill, const Color(0xFFF9A300));
      expect(theme.reduced, isTrue);
    });

    testWidgets('offer the six accents of the settings screen', (tester) async {
      await open(tester);
      for (final (name, color) in const [
        ('Black and white', Color(0xFF171717)),
        ('Sky', Color(0xFF0285F7)),
        ('Violet', Color(0xFF7C4DFF)),
        ('Green', Color(0xFF00BE6A)),
        ('Amber', Color(0xFFF9A300)),
        ('Red', Color(0xFFEE343B)),
      ]) {
        await tester.tap(choice('Accent', name));
        await tester.pump();
        expect(themeOf(tester, find.text(name)).colors.primaryFill, color);
      }
    });

    testWidgets('are reached and pressed by keyboard', (tester) async {
      await open(tester, page: 'tokens');
      // The link to the list, then System and Light.
      for (var press = 0; press < 3; press++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      }
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      expect(themeOf(tester, example('colors')).mode, Brightness.dark);
    });

    testWidgets('say to a screen reader which choice is on', (tester) async {
      final semantics = tester.ensureSemantics();
      await open(tester, accent: 'sky');
      expect(
        tester.getSemantics(choice('Accent', 'Sky')),
        isSemantics(
          label: 'Sky',
          hasCheckedState: true,
          isChecked: true,
          isInMutuallyExclusiveGroup: true,
          hasTapAction: true,
          isFocusable: true,
        ),
      );
      expect(
        tester.getSemantics(choice('Accent', 'Red')),
        isSemantics(label: 'Red', hasCheckedState: true, isChecked: false),
      );
      semantics.dispose();
    });
  });

  testWidgets('an example stands under its name, clear of all around it', (
    tester,
  ) async {
    for (final (width, edge) in const [(390.0, 16.0), (700.0, 32.0)]) {
      await open(tester, page: 'spinner', window: Size(width, 2000));
      Rect name(String of) => tester.getRect(inside(of, of));
      final spinner = tester.getRect(
        find.descendant(of: example('small'), matching: find.byType(PmSpinner)),
      );
      expect((name('small').left, spinner.left), (edge, edge));
      expect(spinner.top - name('small').bottom, 16);
      expect(name('large').top - spinner.bottom, 32);
    }
  });

  testWidgets('the system bars take the mode of the theme', (tester) async {
    await open(tester, mode: 'dark');
    await tester.pump();
    expect(SystemChrome.latestStyle?.statusBarIconBrightness, Brightness.light);
    expect(
      SystemChrome.latestStyle?.systemNavigationBarColor,
      PmColors.dark.background,
    );
    await tester.tap(choice('Mode', 'Light'));
    await tester.pump();
    await tester.pump();
    expect(SystemChrome.latestStyle?.statusBarIconBrightness, Brightness.dark);
    expect(
      SystemChrome.latestStyle?.systemNavigationBarColor,
      PmColors.light.background,
    );
  });

  for (final page in ['', 'tokens', 'motion']) {
    testWidgets(
      '${page == '' ? 'the list' : 'the page $page'} fits a phone, also with text twice as large',
      (tester) async {
        for (final (width, scale) in const [(390.0, 1.0), (320.0, 2.0)]) {
          // Whatever runs out of its room throws here.
          await open(
            tester,
            page: page,
            motion: 'reduced',
            window: Size(width, 812),
            textScale: scale,
          );
          await tester.pump();
          expect(find.byKey(const ValueKey('switch-Mode')), findsOneWidget);
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        }
      },
    );
  }

  for (final page in [tokensPage, motionPage]) {
    for (final example in page.examples) {
      testWidgets(
        'the picture of ${page.name}, ${example.name} shows all of it',
        (tester) async {
          await Alone.show(tester, example);
          final page = tester.state<ScrollableState>(
            find.byType(Scrollable).first,
          );
          expect(page.position.maxScrollExtent, 0);
        },
      );
    }
  }
}
