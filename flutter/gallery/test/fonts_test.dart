// The two fonts as an application gets them: it depends on pickman and declares nothing itself.

import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// The families of pickman in the bundle of this application, each with its files.
Future<Map<String, List<String>>> _families() async {
  final manifest = jsonDecode(
    await rootBundle.loadString('FontManifest.json'),
  ) as List<Object?>;
  return {
    for (final entry in manifest.cast<Map<String, Object?>>())
      if ((entry['family']! as String).startsWith('packages/pickman/'))
        entry['family']! as String: [
          for (final font
              in (entry['fonts']! as List<Object?>)
                  .cast<Map<String, Object?>>())
            font['asset']! as String,
        ],
  };
}

double _width(String text, FontWeight weight, {List<FontFeature>? features}) {
  final painter = TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(
        fontFamily: 'Inter',
        package: 'pickman',
        fontSize: 100,
        fontWeight: weight,
        fontFeatures: features,
      ),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  final width = painter.width;
  painter.dispose();
  return width;
}

const _weights = [FontWeight.w400, FontWeight.w500, FontWeight.w600];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    // A test draws every letter as a box until the fonts of the bundle are loaded.
    for (final MapEntry(key: family, value: files)
        in (await _families()).entries) {
      final loader = FontLoader(family);
      for (final file in files) {
        loader.addFont(rootBundle.load(file));
      }
      await loader.load();
    }
  });

  test(
    'pickman brings the families Inter and JetBrains Mono from its own files',
    () async {
      expect(await _families(), {
        'packages/pickman/Inter': ['packages/pickman/fonts/Inter.ttf'],
        'packages/pickman/JetBrains Mono': [
          'packages/pickman/fonts/JetBrainsMono.ttf',
        ],
      });
    },
  );

  test('Inter has another width in each of the weights 400, 500 and 600', () {
    final widths = [for (final weight in _weights) _width('Settings', weight)];
    expect(widths.toSet(), hasLength(3), reason: 'the widths are $widths');
  });

  test('the ten digits of Inter have one width with tabular figures, in every weight', () {
    for (final weight in _weights) {
      final widths = [
        for (var digit = 0; digit < 10; digit += 1)
          _width(
            '$digit' * 10,
            weight,
            features: const [FontFeature.tabularFigures()],
          ),
      ];
      expect(
        widths.toSet(),
        hasLength(1),
        reason: 'at $weight the widths are $widths',
      );
    }
    final plain = {
      for (var digit = 0; digit < 10; digit += 1)
        _width('$digit' * 10, FontWeight.w400),
    };
    expect(
      plain.length,
      greaterThan(1),
      reason: 'the letters are boxes, not Inter',
    );
  });
}
