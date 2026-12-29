import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/theme/moving.dart';

const press = PmSpring(stiffness: 500, damping: 30, mass: 0.6);
const fade = PmTimed(
  duration: Duration(milliseconds: 160),
  curve: PmCubic(0.4, 0, 0.2, 1),
);

// Where `press` and `standard` are, from design/vectors/.
const pressAfter50 = 0.45708;
const pressAfter300 = 1.001095;
const fadeAfterHalf = 0.775561;

Matcher near(double value) => closeTo(value, 0.0001);

const ms50 = Duration(milliseconds: 50);
const ms80 = Duration(milliseconds: 80);

void main() {
  MovingValue movingValue(MovingKind kind) {
    final value = MovingValue(const TestVSync(), 0, kind);
    addTearDown(value.dispose);
    return value;
  }

  group('MovingValue', () {
    testWidgets('goes on its spring, also over one long frame', (tester) async {
      final value = movingValue(MovingKind.place)..to(1, press);
      await tester.pump();
      expect(value.value, 0);
      await tester.pump(ms50);
      expect(value.value, near(pressAfter50));
      await tester.pump(const Duration(milliseconds: 250));
      expect(value.value, near(pressAfter300));
    });

    testWidgets('tells its listeners, and at rest it schedules no frame', (
      tester,
    ) async {
      final value = movingValue(MovingKind.place);
      final heard = <double>[];
      value.addListener(() => heard.add(value.value));
      expect(tester.binding.hasScheduledFrame, isFalse);

      value.to(1, press);
      expect(value.isMoving, isTrue);
      await tester.pump();
      await tester.pump(ms50);
      expect(heard.last, near(pressAfter50));
      await tester.pump(const Duration(seconds: 2));
      expect(heard.last, 1);
      expect(value.isMoving, isFalse);
      expect(tester.binding.hasScheduledFrame, isFalse);

      value.to(1, press);
      expect(tester.binding.hasScheduledFrame, isFalse);
    });

    testWidgets(
      'takes a new target on its way without a jump, and keeps its speed',
      (tester) async {
        final value = movingValue(MovingKind.place)..to(1, press);
        await tester.pump();
        await tester.pump(ms50);
        value.to(0, press);
        expect(value.value, near(pressAfter50));
        // It still runs towards the old target, with about 11 per second.
        await tester.pump(const Duration(milliseconds: 1));
        expect(
          value.value,
          inExclusiveRange(pressAfter50, pressAfter50 + 0.02),
        );
        await tester.pump(const Duration(seconds: 2));
        expect(value.value, 0);
      },
    );

    testWidgets(
      'with a duration, a new target takes the whole duration again',
      (tester) async {
        final value = movingValue(MovingKind.look)..to(1, fade);
        await tester.pump();
        await tester.pump(ms80);
        expect(value.value, near(fadeAfterHalf));
        value.to(0, fade);
        await tester.pump(ms80);
        expect(value.value, near(fadeAfterHalf * (1 - fadeAfterHalf)));
        await tester.pump(ms80);
        expect(value.value, 0);
      },
    );

    testWidgets(
      'the same target again changes nothing, so a widget may send it in each build',
      (tester) async {
        final value = movingValue(MovingKind.look)..to(1, fade);
        await tester.pump();
        await tester.pump(ms80);
        value.to(1, fade);
        await tester.pump(ms80);
        expect((value.value, value.isMoving), (1, false));
      },
    );

    testWidgets('jump sets it and ends its movement', (tester) async {
      final value = movingValue(MovingKind.place)..to(1, press);
      await tester.pump();
      await tester.pump(ms50);
      value.jump(5);
      expect((value.value, value.isMoving), (5, false));
      await tester.pump(ms50);
      expect(value.value, 5);
      expect(tester.binding.hasScheduledFrame, isFalse);
    });

    testWidgets('a listener may send it on when it arrives', (tester) async {
      final value = movingValue(MovingKind.place);
      value.addListener(() {
        if (value.value == 1) value.to(0, press);
      });
      value.to(1, press);
      await tester.pump();
      await tester.pump(const Duration(seconds: 2));
      expect(value.isMoving, isTrue);
      await tester.pump(const Duration(seconds: 2));
      expect((value.value, value.isMoving), (0, false));
    });

    testWidgets(
      'reduced, a place is at its target in the next frame and a look takes its time',
      (tester) async {
        final place = movingValue(MovingKind.place)
          ..reduced = true
          ..to(1, press);
        final look = movingValue(MovingKind.look)
          ..reduced = true
          ..to(1, fade);
        await tester.pump();
        expect((place.value, place.isMoving), (1, false));
        expect(look.value, 0);
        await tester.pump(ms80);
        expect(look.value, near(fadeAfterHalf));
        await tester.pump(ms80);
        expect(look.value, 1);
      },
    );
  });

  testWidgets(
    'when the platform asks for less motion on the way, a place jumps to its end and a look goes on',
    (tester) async {
      addTearDown(
        tester.platformDispatcher.clearAccessibilityFeaturesTestValue,
      );
      await tester.pumpWidget(const PmTheme(child: _Mover()));
      final mover = tester.state<_MoverState>(find.byType(_Mover));
      mover.place.to(100, press);
      mover.look.to(1, fade);
      await tester.pump();
      await tester.pump(ms50);
      expect(
        tester.getSize(find.byKey(_Mover.box)).width,
        closeTo(100 * pressAfter50, 0.01),
      );

      tester.platformDispatcher.accessibilityFeaturesTestValue =
          const FakeAccessibilityFeatures(reduceMotion: true);
      await tester.pump(const Duration(milliseconds: 30));
      expect(tester.getSize(find.byKey(_Mover.box)).width, 100);
      expect(mover.look.value, near(fadeAfterHalf));
    },
  );

  group('a fill that fades', () {
    Color fill(WidgetTester tester) =>
        tester.widget<ColoredBox>(find.byType(ColoredBox)).color;

    testWidgets('fades between two colours of one theme', (tester) async {
      await tester.pumpWidget(const _Fading(on: false));
      expect(fill(tester), PmColors.light.card);
      await tester.pumpWidget(const _Fading(on: true));
      expect(fill(tester), PmColors.light.card);
      await tester.pump(ms80);
      final halfWay = Color.lerp(
        PmColors.light.card,
        PmColors.light.primaryFill,
        fadeAfterHalf,
      )!;
      expect(fill(tester), isSameColorAs(halfWay, threshold: 0.001));
      await tester.pump(ms80);
      expect(fill(tester), PmColors.light.primaryFill);
      expect(tester.binding.hasScheduledFrame, isFalse);
    });

    testWidgets(
      'has its new colour one frame after mode changes, at rest and on its way',
      (tester) async {
        await tester.pumpWidget(const _Fading(on: false));
        await tester.pumpWidget(const _Fading(on: false, mode: PmMode.dark));
        expect(fill(tester), PmColors.dark.card);
        expect(tester.binding.hasScheduledFrame, isFalse);

        await tester.pumpWidget(const _Fading(on: true, mode: PmMode.dark));
        await tester.pump(ms80);
        expect(fill(tester), isNot(PmColors.dark.primaryFill));
        await tester.pumpWidget(const _Fading(on: true));
        expect(fill(tester), PmColors.light.primaryFill);
        // The frame that the fade had asked for still comes, and then none.
        await tester.pump();
        expect(tester.binding.hasScheduledFrame, isFalse);
      },
    );

    testWidgets(
      'has its new colour one frame after primary changes, at rest and on its way',
      (tester) async {
        const violet = Color(0xFF7C4DFF);
        const green = Color(0xFF00BE6A);
        await tester.pumpWidget(const _Fading(on: true));
        await tester.pumpWidget(const _Fading(on: true, primary: violet));
        expect(fill(tester), violet);
        expect(tester.binding.hasScheduledFrame, isFalse);

        await tester.pumpWidget(const _Fading(on: false, primary: violet));
        await tester.pump(ms80);
        expect(fill(tester), isNot(PmColors.light.card));
        await tester.pumpWidget(const _Fading(on: true, primary: green));
        expect(fill(tester), green);
      },
    );

    testWidgets(
      'fades in from nothing and out to nothing without a tint of another colour',
      (tester) async {
        const colors = PmColors.light;
        const nothing = Color(0x00000000);
        final color = MovingColor(const TestVSync())
          ..to(nothing, fade, colors: colors)
          ..to(colors.destructiveTintHover, fade, colors: colors);
        addTearDown(color.dispose);
        Color seen(double share) => colors.destructiveTintHover.withValues(
          alpha: colors.destructiveTintHover.a * share,
        );
        await tester.pump();
        await tester.pump(ms80);
        expect(
          color.value,
          isSameColorAs(seen(fadeAfterHalf), threshold: 0.001),
        );
        await tester.pump(ms80);

        color.to(nothing, fade, colors: colors);
        await tester.pump();
        await tester.pump(ms80);
        expect(
          color.value,
          isSameColorAs(seen(1 - fadeAfterHalf), threshold: 0.001),
        );
      },
    );

    testWidgets('turns round from the colour it shows', (tester) async {
      await tester.pumpWidget(const _Fading(on: false));
      await tester.pumpWidget(const _Fading(on: true));
      await tester.pump(ms80);
      final halfWay = fill(tester);
      await tester.pumpWidget(const _Fading(on: false));
      expect(fill(tester), halfWay);
      await tester.pump(const Duration(milliseconds: 160));
      expect(fill(tester), PmColors.light.card);
    });
  });
}

/// A widget as the components are: it reads the theme where it draws, and only what moves is built
/// again in each frame.
class _Mover extends StatefulWidget {
  const _Mover();

  static const box = Key('box');

  @override
  State<_Mover> createState() => _MoverState();
}

class _MoverState extends State<_Mover> with TickerProviderStateMixin {
  late final place = MovingValue(this, 0, MovingKind.place);
  late final look = MovingValue(this, 0, MovingKind.look);

  @override
  void dispose() {
    place.dispose();
    look.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    place.reduced = theme.reduced;
    look.reduced = theme.reduced;
    return Align(
      alignment: Alignment.topLeft,
      child: AnimatedBuilder(
        animation: place,
        builder: (context, _) =>
            SizedBox(key: _Mover.box, width: place.value, height: 1),
      ),
    );
  }
}

class _Fading extends StatelessWidget {
  const _Fading({required this.on, this.mode = PmMode.light, this.primary});

  final bool on;
  final PmMode mode;
  final Color? primary;

  @override
  Widget build(BuildContext context) => PmTheme(
    mode: mode,
    primary: switch (primary) {
      null => null,
      final color => PmPrimary(color),
    },
    child: _Fill(on: on),
  );
}

class _Fill extends StatefulWidget {
  const _Fill({required this.on});

  final bool on;

  @override
  State<_Fill> createState() => _FillState();
}

class _FillState extends State<_Fill> with SingleTickerProviderStateMixin {
  late final fill = MovingColor(this);

  @override
  void dispose() {
    fill.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = PmTheme.of(context).colors;
    fill.to(widget.on ? colors.primaryFill : colors.card, fade, colors: colors);
    return AnimatedBuilder(
      animation: fill,
      builder: (context, _) => ColoredBox(color: fill.value),
    );
  }
}
