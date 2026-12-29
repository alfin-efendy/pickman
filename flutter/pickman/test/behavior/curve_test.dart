import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/curve.dart';
import 'package:pickman/src/tokens/value.dart';

import 'vectors.dart';

void main() {
  group('curveAt against design/vectors/curves.json', () {
    final file = readVectors('curves.json');
    final tolerance = file['tolerance'] as double;
    final shares = numbers(file['at']);

    for (final kase in casesOf(file)) {
      test(kase['name'], () {
        final [x1, y1, x2, y2] = numbers(kase['points']);
        final values = numbers(kase['values']);
        expect(values, hasLength(shares.length));
        final tooFarApart = [
          for (final (index, share) in shares.indexed)
            if (curveAt(PmCubic(x1, y1, x2, y2), share) case final got
                when (got - values[index]).abs() > tolerance)
              'at $share: $got against ${values[index]}',
        ];
        expect(tooFarApart, isEmpty);
      });
    }

    test('every case of the file is covered', () {
      expect(casesOf(file).map((kase) => kase['name']), [
        'out',
        'standard',
        'inOut',
      ]);
    });
  });

  group('curveAt outside the duration', () {
    const out = PmCubic(0.16, 1, 0.3, 1);

    test('before the start it is exactly 0', () {
      expect(curveAt(out, -0.5), 0);
    });

    test('at the end and after it, it is exactly 1', () {
      expect([curveAt(out, 1), curveAt(out, 1.5)], [1, 1]);
    });
  });
}
