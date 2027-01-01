import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/tokens/value.dart';

import 'vectors.dart';

const press = PmSpring(stiffness: 500, damping: 30, mass: 0.6);
const glide = PmSpring(stiffness: 360, damping: 32, mass: 0.6);
const critical = PmSpring(stiffness: 100, damping: 20, mass: 1);

/// One spring for each form of the solution: damping below, above and at the critical one.
const forms = {'press': press, 'glide': glide, 'critical': critical};

const fromRest = PmMotionStart(position: 0, target: 1, speed: 0);

/// What a position measured over 0.02 ms says about the speed, per second.
double slope(double Function(double ms) positionAt, double ms) =>
    (positionAt(ms + 0.01) - positionAt(ms - 0.01)) / 0.00002;

Matcher isAtRestAt(double target) => isA<PmMotionState>()
    .having((state) => state.position, 'position', target)
    .having((state) => state.speed, 'speed', 0)
    .having((state) => state.settled, 'settled', isTrue);

void main() {
  group('springAt against design/vectors/springs.json', () {
    final file = readVectors('springs.json');
    final tolerance = file['tolerance'] as double;
    final times = numbers(file['timesMs']);

    for (final kase in casesOf(file)) {
      final [stiffness, damping, mass, speed] = numbers([
        for (final name in ['stiffness', 'damping', 'mass', 'velocity'])
          kase[name],
      ]);
      final spring = PmSpring(
        stiffness: stiffness,
        damping: damping,
        mass: mass,
      );
      final start = PmMotionStart(position: 0, target: 1, speed: speed);

      test('${kase['name']} from speed $speed: the positions', () {
        final positions = numbers(kase['positions']);
        expect(positions, hasLength(times.length));
        final tooFarApart = [
          for (final (index, ms) in times.indexed)
            if (springAt(spring, start, ms).position case final got
                when (got - positions[index]).abs() > tolerance)
              'after $ms ms: $got against ${positions[index]}',
        ];
        expect(tooFarApart, isEmpty);
      });

      test('${kase['name']} from speed $speed: settledMs', () {
        // As the file defines it: from this millisecond on, the distance to 1 stays at or below 0.01.
        var settledMs = 0;
        for (var ms = 0; ms < 3000; ms++) {
          if ((springAt(spring, start, ms.toDouble()).position - 1).abs() >
              0.01) {
            settledMs = ms + 1;
          }
        }
        expect(settledMs, closeTo(kase['settledMs'] as int, 1));
      });
    }

    test('every case of the file is covered', () {
      expect(casesOf(file), hasLength(18));
    });
  });

  group('a spring that gets a new target after 100 ms', () {
    for (final MapEntry(key: name, value: spring) in forms.entries) {
      test('$name keeps its position and its speed', () {
        final before = springAt(spring, fromRest, 100);
        expect(before.speed, greaterThan(1));
        final turned = PmMotionStart(
          position: before.position,
          target: 3,
          speed: before.speed,
        );
        final after = springAt(spring, turned, 0);
        expect(after.position, closeTo(before.position, 1e-12));
        expect(after.speed, closeTo(before.speed, 1e-12));
      });

      test('$name says the speed at which its position really changes', () {
        final measured = slope(
          (ms) => springAt(spring, fromRest, ms).position,
          100,
        );
        expect(measured, greaterThan(1));
        expect(springAt(spring, fromRest, 100).speed, closeTo(measured, 1e-4));
      });
    }
  });

  group('a spring in steps', () {
    for (final MapEntry(key: name, value: spring) in forms.entries) {
      test(
        '$name is at the same place after one step of 250 ms and after 250 steps of 1 ms',
        () {
          var state = springAt(spring, fromRest, 1);
          for (var step = 1; step < 250; step++) {
            final next = PmMotionStart(
              position: state.position,
              target: 1,
              speed: state.speed,
            );
            state = springAt(spring, next, 1);
          }
          expect(state.position, greaterThan(0.5));
          expect(
            state.position,
            closeTo(springAt(spring, fromRest, 250).position, 0.0001),
          );
        },
      );
    }
  });

  group('the end of a spring', () {
    test('press passes its target and has not settled there', () {
      final state = springAt(press, fromRest, 200);
      expect(state.position, greaterThan(1));
      expect(state.settled, isFalse);
    });

    test('a spring that crosses its target at speed has not settled', () {
      final state = springAt(
        press,
        const PmMotionStart(position: 1, target: 1, speed: 8),
        0,
      );
      expect(state.position, closeTo(1, 1e-12));
      expect(state.speed, closeTo(8, 1e-12));
      expect(state.settled, isFalse);
    });

    for (final MapEntry(key: name, value: spring) in forms.entries) {
      test(
        '$name is exactly at its target after a very long time, and rests',
        () {
          const start = PmMotionStart(position: 0.1, target: 0.7, speed: 8);
          for (final ms in [10000.0, 1e9]) {
            expect(springAt(spring, start, ms), isAtRestAt(0.7));
          }
        },
      );
    }

    test('a time before the start is the start', () {
      final state = springAt(
        glide,
        const PmMotionStart(position: 0.2, target: 1, speed: 3),
        -50,
      );
      expect(state.position, closeTo(0.2, 1e-12));
      expect(state.speed, closeTo(3, 1e-12));
    });
  });

  group('transitionAt', () {
    const start = PmMotionStart(position: 10, target: 30, speed: 0);
    const timed = PmTimed(
      duration: Duration(milliseconds: 200),
      curve: PmCubic(0.4, 0, 0.2, 1),
    );

    test('with a spring it answers as springAt does', () {
      final answer = transitionAt(press, start, 60);
      final wanted = springAt(press, start, 60);
      expect(
        (answer.position, answer.speed, answer.settled),
        (wanted.position, wanted.speed, wanted.settled),
      );
      expect(answer.position, greaterThan(11));
    });

    test('with a duration it stands where the curve is at that share', () {
      // curves.json: standard is at 0.236587 after a quarter and at 0.775561 after a half.
      expect(
        transitionAt(timed, start, 50).position,
        closeTo(10 + 20 * 0.236587, 0.0005),
      );
      expect(
        transitionAt(timed, start, 100).position,
        closeTo(10 + 20 * 0.775561, 0.0005),
      );
    });

    test(
      'with a duration it says the speed at which its position really changes',
      () {
        final measured = slope(
          (ms) => transitionAt(timed, start, ms).position,
          80,
        );
        expect(measured, greaterThan(1));
        expect(transitionAt(timed, start, 80).speed, closeTo(measured, 0.005));
      },
    );

    test(
      'with a duration it settles when the duration is over, not before',
      () {
        expect(transitionAt(timed, start, 199).settled, isFalse);
        expect(transitionAt(timed, start, 200), isAtRestAt(30));
        expect(transitionAt(timed, start, 1e9), isAtRestAt(30));
      },
    );

    test('a duration of 0 answers with the target', () {
      final atOnce = PmTimed(duration: Duration.zero, curve: timed.curve);
      expect(transitionAt(atOnce, start, 0), isAtRestAt(30));
    });

    test(
      'a duration of 0 answers with the target also at a time before the start',
      () {
        final atOnce = PmTimed(duration: Duration.zero, curve: timed.curve);
        expect(transitionAt(atOnce, start, -3), isAtRestAt(30));
      },
    );
  });
}
