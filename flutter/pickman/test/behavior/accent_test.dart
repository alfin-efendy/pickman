import 'dart:math';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/accent.dart';
import 'package:pickman/src/tokens/tokens.dart';

import 'vectors.dart';

/// The colour of `#rrggbb`.
Color parse(String value) =>
    Color(0xff000000 | int.parse(value.substring(1), radix: 16));

/// The four channels of a colour, with 8 bits each.
List<int> channels(Color color) => [
  for (final shift in [24, 16, 8, 0]) (color.toARGB32() >> shift) & 0xff,
];

int channelsApart(Color a, Color b) {
  final (left, right) = (channels(a), channels(b));
  return [for (var i = 0; i < 4; i++) (left[i] - right[i]).abs()].reduce(max);
}

PmSurfaces surfacesOf(PmColors colors) =>
    PmSurfaces(page: colors.background, card: colors.card);

void main() {
  group('accentFamily against design/vectors/accent.json', () {
    final file = readVectors('accent.json');
    final tolerance = file['tolerance'] as int;

    for (final kase in casesOf(file)) {
      final mode = Brightness.values.byName(kase['mode']);
      final colors = mode == Brightness.light ? PmColors.light : PmColors.dark;

      test('${kase['fill']} in ${kase['mode']}', () {
        final family = accentFamily(
          parse(kase['fill']),
          surfacesOf(colors),
          mode,
        );
        final roles = {
          'fill': family.fill,
          'on': family.on,
          'hover': family.hover,
          'pressed': family.pressed,
          'text': family.text,
          'outline': family.outline,
        };
        final tooFarApart = [
          for (final MapEntry(key: role, value: got) in roles.entries)
            if (channelsApart(got, parse(kase[role])) > tolerance)
              '$role: ${channels(got)} against ${channels(parse(kase[role]))}',
        ];
        expect(tooFarApart, isEmpty);
      });
    }

    test('every case of the file is covered', () {
      expect(casesOf(file), hasLength(34));
    });
  });

  test(
    'the tints are the fill at their alpha and not mixed with a surface',
    () {
      final family = accentFamily(
        const Color(0xffee343b),
        surfacesOf(PmColors.light),
        Brightness.light,
      );
      // 0.10 and 0.16 of 255, rounded: 26 and 41.
      expect(channels(family.tint), [26, 0xee, 0x34, 0x3b]);
      expect(channels(family.tintHover), [41, 0xee, 0x34, 0x3b]);
    },
  );
}
