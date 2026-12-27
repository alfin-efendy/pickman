import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/looping.dart';

const inOut = PmCubic(0.77, 0, 0.175, 1);
const ms350 = Duration(milliseconds: 350);

void main() {
  LoopingValue pulse({bool keep = false}) {
    final value = LoopingValue(
      const TestVSync(),
      const [1, 0.4, 1],
      const Duration(milliseconds: 1400),
      inOut,
      keep: keep,
    );
    addTearDown(value.dispose);
    return value;
  }

  /// The values after 0, 350, 700, 1050 and 1400 ms, counted from the next frame.
  Future<List<double>> round(WidgetTester tester, LoopingValue value) async {
    await tester.pump();
    final seen = [value.value];
    for (var step = 0; step < 4; step++) {
      await tester.pump(ms350);
      seen.add(value.value);
    }
    return seen;
  }

  // The curve is at 0.595971 after half of its time, from design/vectors/curves.json.
  const down = 1 - 0.6 * 0.595971;
  const up = 0.4 + 0.6 * 0.595971;
  final wholeRound = [
    for (final value in [1.0, down, 0.4, up, 1.0]) closeTo(value, 0.0001),
  ];

  testWidgets(
    'goes through its values, with the curve once between two, and begins again',
    (tester) async {
      final value = pulse();
      var heard = 0;
      value.addListener(() => heard++);
      expect(await round(tester, value), wholeRound);
      expect(heard, greaterThanOrEqualTo(4));
      await tester.pump(ms350);
      expect(value.value, closeTo(down, 0.0001));
      await tester.pump(ms350);
      expect(value.value, closeTo(0.4, 0.0001));
    },
  );

  testWidgets('reduced, it rests at the last value and schedules no frame', (
    tester,
  ) async {
    final value = pulse();
    await tester.pump();
    await tester.pump(ms350);
    value.reduced = true;
    expect(value.value, 1);
    await tester.pump(ms350);
    expect(value.value, 1);
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('with keep it goes on while motion is reduced', (tester) async {
    final value = pulse(keep: true)..reduced = true;
    expect(await round(tester, value), wholeRound);
  });

  testWidgets('begins with its first value when motion comes back', (
    tester,
  ) async {
    final value = pulse()..reduced = true;
    await tester.pump(ms350);
    value.reduced = false;
    expect(await round(tester, value), wholeRound);
  });

  testWidgets('says how many loops move now', (tester) async {
    expect(LoopingValue.moving, 0);
    final value = pulse();
    final other = LoopingValue(
      const TestVSync(),
      const [0, 1],
      const Duration(seconds: 1),
      inOut,
    );
    expect(LoopingValue.moving, 2);
    value.reduced = true;
    expect(LoopingValue.moving, 1);
    value.reduced = false;
    expect(LoopingValue.moving, 2);
    other.dispose();
    expect(LoopingValue.moving, 1);
  });
}
