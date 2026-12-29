import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart' show german;

const red = Color(0xFFEE343B);
const ms350 = Duration(milliseconds: 350);

Widget around(
  Widget child, {
  bool reduced = false,
  PmWords words = PmWords.english,
  Color? color,
}) => PmTheme(
  mode: PmMode.light,
  motion: reduced ? PmMotionSetting.reduced : PmMotionSetting.system,
  words: words,
  child: Directionality(
    textDirection: TextDirection.ltr,
    child: Center(
      child: DefaultTextStyle(
        style: TextStyle(color: color),
        child: child,
      ),
    ),
  ),
);

/// One arc of the ring, with its angles in degrees.
typedef Arc = ({double start, double sweep, double opacity, double width});

/// What the Spinner draws now: first the track, then the arc.
List<Arc> drawn(WidgetTester tester) {
  final arcs = <Arc>[];
  double degrees(Object? radians) => (radians! as double) * 180 / math.pi;
  expect(
    find.byType(PmSpinner),
    paints..everything((method, arguments) {
      if (method == #drawArc) {
        final paint = arguments[4] as Paint;
        arcs.add((
          start: degrees(arguments[1]),
          sweep: degrees(arguments[2]),
          opacity: paint.color.a,
          width: paint.strokeWidth,
        ));
      }
      return true;
    }),
  );
  return arcs;
}

/// What it draws after 0, 350 and 700 ms.
Future<List<List<Arc>>> watched(WidgetTester tester) async {
  final seen = [drawn(tester)];
  for (var step = 0; step < 2; step++) {
    await tester.pump(ms350);
    seen.add(drawn(tester));
  }
  return seen;
}

void main() {
  testWidgets(
    'with motion it turns once per second, evenly, and stays as bright',
    (tester) async {
      await tester.pumpWidget(around(const PmSpinner()));
      final seen = await watched(tester);
      final start = seen.first.last.start;
      expect(
        [for (final arcs in seen) arcs.last.start - start],
        [closeTo(0, 0.01), closeTo(126, 0.01), closeTo(252, 0.01)],
      );
      expect([
        for (final arcs in seen) arcs.last.opacity,
      ], everyElement(closeTo(1, 0.001)));
      await tester.pump(const Duration(milliseconds: 300));
      expect(drawn(tester).last.start, closeTo(start, 0.01));
    },
  );

  testWidgets('it and its ring are twice as large at a text size of 200%', (
    tester,
  ) async {
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2)),
        child: around(const PmSpinner()),
      ),
    );
    expect(tester.getSize(find.byType(PmSpinner)), const Size.square(32));
    expect([for (final arc in drawn(tester)) arc.width], [4, 4]);
  });

  testWidgets(
    'under reduced motion it stands still and its opacity goes to 0.4 and back',
    (tester) async {
      await tester.pumpWidget(around(const PmSpinner(), reduced: true));
      final seen = await watched(tester);
      expect({for (final arcs in seen) arcs.last.start}, hasLength(1));
      // inOut is at 0.595971 after half of its time, from design/vectors/curves.json.
      const down = 1 - 0.6 * 0.595971;
      expect(
        [for (final arcs in seen) arcs.last.opacity],
        [closeTo(1, 0.005), closeTo(down, 0.005), closeTo(0.4, 0.005)],
      );
      expect(
        [for (final arcs in seen) arcs.first.opacity],
        [closeTo(0.2, 0.005), closeTo(0.2 * down, 0.005), closeTo(0.08, 0.005)],
      );
      await tester.pump(ms350 * 2);
      expect(drawn(tester).last.opacity, closeTo(1, 0.005));
    },
  );

  testWidgets(
    'it stops turning when motion is reduced on the way, and turns again after it',
    (tester) async {
      await tester.pumpWidget(around(const PmSpinner()));
      await tester.pump(ms350);
      await tester.pumpWidget(around(const PmSpinner(), reduced: true));
      final still = drawn(tester).last.start;
      await tester.pump(ms350);
      expect(drawn(tester).last.start, still);
      expect(drawn(tester).last.opacity, lessThan(0.9));
      await tester.pumpWidget(around(const PmSpinner()));
      await tester.pump(ms350);
      expect(drawn(tester).last.start, isNot(closeTo(still, 1)));
      expect(drawn(tester).last.opacity, closeTo(1, 0.001));
    },
  );

  testWidgets(
    'it is a ring in the colour of the text around it, a quarter of it at full opacity',
    (tester) async {
      await tester.pumpWidget(around(const PmSpinner(), color: red));
      final [track, arc] = drawn(tester);
      expect(track.sweep + arc.sweep, closeTo(360, 0.01));
      expect(arc.sweep, closeTo(90, 0.01));
      expect(track.opacity, closeTo(0.2, 0.005));
      expect(arc.opacity, 1);
      expect((track.width, arc.width), (2, 2));
      expect(
        find.byType(PmSpinner),
        paints
          ..arc()
          ..arc(color: red),
      );
    },
  );

  testWidgets('it is 14, 16 or 24 wide, and 16 when nobody says it', (
    tester,
  ) async {
    for (final (spinner, side) in const [
      (PmSpinner(size: PmSpinnerSize.sm), 14.0),
      (PmSpinner(), 16.0),
      (PmSpinner(size: PmSpinnerSize.lg), 24.0),
    ]) {
      await tester.pumpWidget(around(spinner));
      expect(tester.getSize(find.byType(PmSpinner)), Size.square(side));
    }
  });

  group('for a screen reader it is a status', () {
    for (final (what, spinner, words, name) in const [
      ('called Loading', PmSpinner(), PmWords.english, 'Loading'),
      (
        'called as its label says',
        PmSpinner(label: 'Loading models'),
        PmWords.english,
        'Loading models',
      ),
      ('called with the word of the theme', PmSpinner(), german, 'Lädt'),
    ]) {
      testWidgets(what, (tester) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(around(spinner, words: words));
        final node = tester.getSemantics(find.byType(PmSpinner));
        expect((node.role, node.label), (SemanticsRole.status, name));
        semantics.dispose();
      });
    }
  });
}
