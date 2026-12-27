import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/report.dart';

const sky = Color(0xFF0285F7);
const violet = Color(0xFF7C4DFF);
const black = Color(0xFF000000);
const white = Color(0xFFFFFFFF);

void main() {
  /// What a widget below the theme reads, each time it is built.
  late PmThemeData seen;
  final reader = Builder(
    builder: (context) {
      seen = PmTheme.of(context);
      return const SizedBox();
    },
  );

  Future<PmThemeData> read(
    WidgetTester tester, {
    PmMode mode = PmMode.light,
    PmPrimary? primary,
    PmMotionSetting motion = PmMotionSetting.system,
    PmWords words = PmWords.english,
    PmFonts fonts = const PmFonts(),
  }) async {
    await tester.pumpWidget(
      PmTheme(
        mode: mode,
        primary: primary,
        motion: motion,
        words: words,
        fonts: fonts,
        child: reader,
      ),
    );
    return seen;
  }

  group('mode', () {
    testWidgets('system follows the platform in the next frame', (
      tester,
    ) async {
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
      await read(tester, mode: PmMode.system);
      expect(seen.colors, same(PmColors.light));
      expect(seen.mode, Brightness.light);

      tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
      await tester.pump();
      expect(seen.colors, same(PmColors.dark));
      expect(seen.mode, Brightness.dark);

      tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
      await tester.pump();
      expect(seen.colors, same(PmColors.light));
    });

    testWidgets('light and dark stay as the application says', (tester) async {
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
      expect((await read(tester, mode: PmMode.light)).mode, Brightness.light);
      tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
      expect((await read(tester, mode: PmMode.dark)).mode, Brightness.dark);
    });
  });

  group('primary', () {
    testWidgets('#0285f7 is the fill itself, with black on it', (tester) async {
      final colors = (await read(tester, primary: const PmPrimary(sky))).colors;
      expect(colors.primaryFill, sky);
      expect(colors.primaryOn, black);
      expect(colors.selection, const Color(0x400285F7));
      expect(colors.destructiveFill, PmColors.light.destructiveFill);
      expect(colors.background, PmColors.light.background);
    });

    testWidgets('a pair gives one colour to light and one to dark', (
      tester,
    ) async {
      const pair = PmPrimary.pair(light: Color(0xFF001F5B), dark: sky);
      final light = (await read(tester, primary: pair)).colors;
      expect((light.primaryFill, light.primaryOn), (pair.light, white));
      final dark = (await read(
        tester,
        primary: pair,
        mode: PmMode.dark,
      )).colors;
      expect((dark.primaryFill, dark.primaryOn), (sky, black));
    });

    testWidgets('without one, the kit has its own pair, also after another', (
      tester,
    ) async {
      await read(tester, primary: const PmPrimary(sky));
      expect((await read(tester)).colors, same(PmColors.light));
    });

    testWidgets(
      'one with transparency is refused: the last valid one stays, and one line says so',
      (tester) async {
        final lines = <String?>[];
        final print = debugPrint;
        debugPrint = (message, {wrapWidth}) => lines.add(message);
        const pale = PmPrimary(Color(0x800285F7));
        const halfPale = PmPrimary.pair(light: sky, dark: Color(0x800285F7));
        try {
          forgetReports();
          await read(tester, primary: pale);
          expect(seen.colors, same(PmColors.light));

          await read(tester, primary: const PmPrimary(violet));
          await read(tester, primary: pale);
          expect(seen.colors.primaryFill, violet);
          for (final mode in [PmMode.light, PmMode.dark]) {
            await read(tester, mode: mode, primary: halfPale);
            expect(seen.colors.primaryFill, violet);
          }
        } finally {
          debugPrint = print;
        }
        expect(lines, hasLength(1));
        expect(lines.single, startsWith('pickman: '));
        expect(lines.single, contains('#0285f780'));
      },
    );

    testWidgets('the same accent, written again, gives the same colours', (
      tester,
    ) async {
      PmPrimary written() => PmPrimary(Color(sky.toARGB32()));
      final before = (await read(tester, primary: written())).colors;
      final after = (await read(tester, primary: written())).colors;
      expect(before.primaryFill, sky);
      expect(after, same(before));
    });
  });

  group('motion', () {
    testWidgets(
      'is not reduced by itself, and reduced when the application says so',
      (tester) async {
        expect((await read(tester)).reduced, isFalse);
        final asked = await read(tester, motion: PmMotionSetting.reduced);
        expect(asked.reduced, isTrue);
      },
    );

    for (final (name, features) in const [
      ('reduce motion', FakeAccessibilityFeatures(reduceMotion: true)),
      (
        'disable animations',
        FakeAccessibilityFeatures(disableAnimations: true),
      ),
    ]) {
      testWidgets('is reduced while the platform sets "$name"', (tester) async {
        addTearDown(
          tester.platformDispatcher.clearAccessibilityFeaturesTestValue,
        );
        await read(tester);
        tester.platformDispatcher.accessibilityFeaturesTestValue = features;
        await tester.pump();
        expect(seen.reduced, isTrue);
        tester.platformDispatcher.clearAccessibilityFeaturesTestValue();
        await tester.pump();
        expect(seen.reduced, isFalse);
      });
    }
  });

  testWidgets(
    'reduced motion and the text scale are read where a widget draws',
    (tester) async {
      Widget below({
        bool reduceMotion = false,
        bool disableAnimations = false,
        double scale = 1,
      }) => PmTheme(
        child: Builder(
          builder: (context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              reduceMotion: reduceMotion,
              disableAnimations: disableAnimations,
              textScaler: TextScaler.linear(scale),
            ),
            child: reader,
          ),
        ),
      );
      await tester.pumpWidget(below(reduceMotion: true));
      expect(seen.reduced, isTrue);
      await tester.pumpWidget(below());
      expect(seen.reduced, isFalse);
      await tester.pumpWidget(below(disableAnimations: true));
      expect(seen.reduced, isTrue);

      // Flutter enlarges the size of a text and leaves its tracking alone, so the theme does that.
      await tester.pumpWidget(below(scale: 2));
      expect(seen.text.display.fontSize, 48);
      expect(seen.text.display.letterSpacing, closeTo(-2.4, 1e-9));
    },
  );

  testWidgets(
    'words are the English ones until the application gives its own',
    (tester) async {
      expect((await read(tester)).words, same(PmWords.english));
      const own = PmWords(
        close: 'Tutup',
        back: 'Kembali',
        noResults: 'Tidak ada hasil',
        oneResult: '1 hasil',
        results: '{count} hasil',
        loading: 'Memuat',
        notifications: 'Notifikasi',
        cut: 'Potong',
        copy: 'Salin',
        paste: 'Tempel',
        selectAll: 'Pilih semua',
      );
      expect((await read(tester, words: own)).words.loading, 'Memuat');
    },
  );

  testWidgets('gives the other groups as the tokens write them', (
    tester,
  ) async {
    final theme = await read(tester);
    expect(theme.space, same(PmSpace.base));
    expect(theme.radius, same(PmRadius.base));
    expect(theme.shadow, same(PmShadow.base));
    expect(theme.motion, same(PmMotion.base));
  });

  group('text', () {
    List<String?> familiesOf(PmText text) => [
      for (final style in [
        text.display,
        text.title,
        text.heading,
        text.subheading,
        text.body,
        text.label,
        text.caption,
        text.captionStrong,
        text.micro,
        text.code,
      ])
        style.fontFamily,
    ];
    const inter = 'packages/pickman/Inter';
    const mono = 'packages/pickman/JetBrains Mono';

    testWidgets('every style names the fonts of the package', (tester) async {
      final text = (await read(tester)).text;
      expect(familiesOf(text), [for (var n = 0; n < 9; n++) inter, mono]);
      expect(text.familySans.first, inter);
    });

    testWidgets(
      'another family for sans reaches every style but code, and one for mono only code',
      (tester) async {
        final sans = await read(tester, fonts: const PmFonts(sans: 'Lora'));
        expect(familiesOf(sans.text), [
          for (var n = 0; n < 9; n++) 'Lora',
          mono,
        ]);
        final other = await read(tester, fonts: const PmFonts(mono: 'Iosevka'));
        expect(familiesOf(other.text), [
          for (var n = 0; n < 9; n++) inter,
          'Iosevka',
        ]);
      },
    );

    testWidgets(
      'a style has the size, the line, the weight and the tracking of its token',
      (tester) async {
        final title = (await read(tester)).text.title;
        expect(title.fontSize, 30);
        expect(title.fontSize! * title.height!, 36);
        expect(title.fontWeight, FontWeight.w500);
        expect(title.letterSpacing, -0.75);
        expect(title.color, isNull, reason: 'the text around it decides');
      },
    );
  });

  testWidgets(
    'a theme above the Navigator reaches every route and every overlay',
    (tester) async {
      final navigator = GlobalKey<NavigatorState>();
      Widget application(PmMode mode) => PmTheme(
        mode: mode,
        child: WidgetsApp(
          color: PmColors.light.background,
          navigatorKey: navigator,
          onGenerateRoute: (settings) => PageRouteBuilder<void>(
            settings: settings,
            pageBuilder: (context, _, _) => const SizedBox(),
          ),
        ),
      );
      final modes = <String, Brightness>{};
      Widget named(String name) => Builder(
        builder: (context) {
          modes[name] = PmTheme.of(context).mode;
          return const SizedBox();
        },
      );

      await tester.pumpWidget(application(PmMode.dark));
      navigator.currentState!.push(
        PageRouteBuilder<void>(pageBuilder: (context, _, _) => named('route')),
      );
      final entry = OverlayEntry(builder: (context) => named('overlay'));
      navigator.currentState!.overlay!.insert(entry);
      await tester.pumpAndSettle();
      expect(modes, {'route': Brightness.dark, 'overlay': Brightness.dark});

      await tester.pumpWidget(application(PmMode.light));
      expect(modes, {'route': Brightness.light, 'overlay': Brightness.light});
      entry
        ..remove()
        ..dispose();
    },
  );

  testWidgets('a widget without a theme above it is told to put one there', (
    tester,
  ) async {
    await tester.pumpWidget(reader);
    expect(
      tester.takeException(),
      isA<FlutterError>().having((e) => '$e', 'text', contains('PmTheme')),
    );
  });
}
