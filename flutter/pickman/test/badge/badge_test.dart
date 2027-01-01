// What the cases of design/components/badge.json cannot say.

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/curve.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/shared/exchange.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/shared/spinner_ring.dart';

import '../shared/stage.dart';

const light = PmColors.light;

const ms60 = Duration(milliseconds: 60);

final badge = find.byType(PmBadge);
final ring = find.byType(SpinnerRing);

void main() {
  /// A spring of the tokens on its way from 0 to 1. The vectors of design/ hold it to its place.
  double spring(PmSpring spring, double ms) => springAt(
    spring,
    const PmMotionStart(position: 0, target: 1, speed: 0),
    ms,
  ).position;
  final motion = PmMotion.base;
  double swap(double ms) => spring(
    PmSpring(
      stiffness: motion.springSwapStiffness,
      damping: motion.springSwapDamping,
      mass: motion.springSwapMass,
    ),
    ms,
  );
  double glide(double ms) => spring(
    PmSpring(
      stiffness: motion.springGlideStiffness,
      damping: motion.springGlideDamping,
      mass: motion.springGlideMass,
    ),
    ms,
  );

  Rect of(WidgetTester tester, String text) => tester.getRect(find.text(text));

  /// How much of a label is seen, by all that it stands in.
  double seen(WidgetTester tester, String text) => tester
      .widgetList<Opacity>(
        find.ancestor(of: find.text(text), matching: find.byType(Opacity)),
      )
      .fold(1, (all, one) => all * one.opacity);

  group('a new label', () {
    const red = Color(0xFFB00020);

    testWidgets('comes from 8 below while the old one leaves 8 upwards, and '
        'the width follows', (tester) async {
      await tester.pumpWidget(app(const PmBadge(label: 'Off')));
      final before = tester.getSize(badge);
      final rest = tester.getCenter(badge).dy;
      await tester.pumpWidget(app(const PmBadge(label: 'Switched on')));
      double y(String text) => of(tester, text).center.dy - rest;

      // 14 letters of 12 wide each, and 8 at each side.
      double width() => tester.getSize(badge).width;
      expect(y('Off'), closeTo(0, 0.001));
      expect(y('Switched on'), closeTo(8, 0.001));
      expect(width(), closeTo(before.width, 0.001));
      final whole = of(tester, 'Switched on').width + 16;

      await tester.pump(ms60);
      final left = curveAt(motion.curveOut, 0.5);
      expect(y('Off'), closeTo(-8 * left, 0.001));
      expect(y('Switched on'), closeTo(8 * (1 - swap(60)), 0.001));
      expect(
        width(),
        closeTo(before.width + (whole - before.width) * glide(60), 0.01),
      );

      await tester.pump(ms60);
      expect(find.text('Off'), findsNothing);
      expect(y('Switched on'), closeTo(8 * (1 - swap(120)), 0.001));

      await tester.pump(const Duration(milliseconds: 180));
      expect(y('Switched on'), closeTo(8 * (1 - swap(300)), 0.001));
      expect(
        width(),
        closeTo(before.width + (whole - before.width) * glide(300), 0.01),
      );
      await tester.pumpAndSettle();
      expect(y('Switched on'), 0);
      expect(width(), whole);
      expect(tester.getSize(badge).height, 24);
    });

    testWidgets('fades with its movement, and so does the old one', (
      tester,
    ) async {
      await tester.pumpWidget(app(const PmBadge(label: 'Off')));
      expect(seen(tester, 'Off'), 1);
      await tester.pumpWidget(app(const PmBadge(label: 'On')));
      for (var at = 0; at < 120; at += 30) {
        if (at > 0) await tester.pump(const Duration(milliseconds: 30));
        final left = curveAt(motion.curveOut, at / 120);
        expect(seen(tester, 'Off'), closeTo(1 - left, 0.001), reason: '$at');
        expect(seen(tester, 'On'), closeTo(swap(at + 0.0), 0.001));
      }
      await tester.pump(const Duration(milliseconds: 30));
      expect(find.text('Off'), findsNothing);

      // The spring goes further than its end, and the opacity does not.
      var furthest = 0.0;
      for (var at = 140; at < 600; at += 20) {
        await tester.pump(const Duration(milliseconds: 20));
        furthest = math.max(furthest, swap(at + 0.0));
        expect(seen(tester, 'On'), inInclusiveRange(0, 1));
      }
      expect(furthest, greaterThan(1));
      await tester.pumpAndSettle();
      expect(seen(tester, 'On'), 1);
    });

    for (final reduced in [false, true]) {
      testWidgets('lets the old one leave each time, also the next one'
          '${reduced ? ', at once under reduced motion' : ''}', (tester) async {
        Widget at(String label) => app(PmBadge(label: label), reduced: reduced);
        await tester.pumpWidget(at('One'));
        for (final (old, label) in [('One', 'Two'), ('Two', 'Three')]) {
          await tester.pumpWidget(at(label));
          if (reduced) expect(find.text(old), findsNothing);
          await tester.pump(ms60);
          expect(seen(tester, label), inExclusiveRange(0, 1));
          if (!reduced) expect(seen(tester, old), inExclusiveRange(0, 1));
          await tester.pumpAndSettle();
          expect(find.byType(Text), findsOneWidget);
        }
      });
    }

    testWidgets('is cut off at the edges of the badge while it comes', (
      tester,
    ) async {
      await tester.pumpWidget(app(const PmBadge(label: 'Off')));
      await tester.pumpWidget(app(const PmBadge(label: 'Switched on')));
      final place = tester.getRect(badge);
      final shown = await shownBy(tester);
      for (final outside in [
        Rect.fromLTRB(place.left, place.bottom, place.right, place.bottom + 9),
        Rect.fromLTRB(place.right, place.top, place.right + 90, place.bottom),
      ]) {
        expect(shown.within(outside), {light.background});
      }
      await tester.pumpAndSettle();
    });

    testWidgets(
      'and the old one stay in the place of the label while a Spinner '
      'or an icon comes or goes',
      (tester) async {
        const not = PmBadge(
          label: 'Not connected',
          variant: PmBadgeVariant.destructive,
        );
        const loads = PmBadge(label: 'Connecting…', loading: true);
        const done = PmBadge(
          label: 'Connected',
          variant: PmBadgeVariant.success,
        );
        const shows = PmBadge(
          label: 'On',
          variant: PmBadgeVariant.success,
          icon: PmIcon(PmIcons.check),
        );
        for (final (from, to) in [
          (not, loads),
          (loads, not),
          (loads, done),
          (not, shows),
          (shows, not),
          (shows, loads),
        ]) {
          await tester.pumpWidget(const SizedBox());
          await tester.pumpWidget(app(from));
          await tester.pumpWidget(app(to));
          var passed = 0;
          for (var at = 0; at < 400; at += 15) {
            if (at > 0) await tester.pump(const Duration(milliseconds: 15));
            final place = tester.getRect(badge);
            // What one sees of the Spinner and of the icon, each in the room that it has so far.
            final fronts = find.descendant(
              of: badge,
              matching: find.byWidgetPredicate(
                (part) =>
                    part is Part &&
                    (part.name == 'spinner' || part.name == 'icon'),
              ),
            );
            var start = place.left + 8;
            for (final front in fronts.evaluate()) {
              final slot = tester.getRect(
                find
                    .ancestor(
                      of: find.byElementPredicate((one) => one == front),
                      matching: find.byType(ClipRect),
                    )
                    .first,
              );
              start = math.max(start, slot.right);
            }
            final room = tester.getRect(find.byType(Exchange));
            final texts = find
                .descendant(of: badge, matching: find.byType(Text))
                .evaluate();
            passed += texts.length - 1;
            expect(
              room.left,
              greaterThan(start - 0.01),
              reason: 'after $at ms',
            );
            expect(room.right, lessThan(place.right - 8 + 0.01));
            // On its way each of them is cut at the edges of that room.
            final box = tester.renderObject(
              find
                  .descendant(
                    of: find.byType(Exchange),
                    matching: find.byWidgetPredicate(
                      (one) => one is MultiChildRenderObjectWidget,
                    ),
                  )
                  .first,
            );
            for (final text in texts) {
              final shown = tester.getRect(
                find.byElementPredicate((one) => one == text),
              );
              final isInside =
                  shown.left > room.left - 0.01 &&
                  shown.right < room.right + 0.01;
              RenderObject child = text.renderObject!;
              while (child.parent != box) {
                child = child.parent!;
              }
              final cut = box.describeApproximatePaintClip(child);
              expect(
                isInside ||
                    (cut != null && (cut.width - room.width).abs() < 0.01),
                isTrue,
                reason: '${to.label} after $at ms: $shown in $room, cut $cut',
              );
            }
          }
          expect(passed, greaterThan(5), reason: to.label);
        }
      },
    );

    testWidgets('wins over one that has not ended yet, and nothing piles up', (
      tester,
    ) async {
      await tester.pumpWidget(app(const PmBadge(label: 'One')));
      await tester.pumpWidget(app(const PmBadge(label: 'Two')));
      await tester.pump(ms16);
      final at = of(tester, 'Two').top;
      final before = seen(tester, 'Two');
      expect(before, inExclusiveRange(0, 0.5));
      await tester.pumpWidget(app(const PmBadge(label: 'Three')));
      expect(seen(tester, 'Two'), closeTo(before, 0.001), reason: 'no flash');
      expect(seen(tester, 'Three'), 0);
      expect(find.text('One'), findsNothing);
      expect(of(tester, 'Two').top, closeTo(at, 0.001), reason: 'no jump');
      expect(find.text('Three'), findsOneWidget);
      await tester.pumpWidget(app(const PmBadge(label: 'Four')));
      expect(find.byType(Text), findsNWidgets(2));
      await tester.pumpAndSettle();
      expect(find.byType(Text), findsOneWidget);
      expect(of(tester, 'Four').center.dy, tester.getCenter(badge).dy);
    });

    for (final isMode in [true, false]) {
      testWidgets('and the old one take the colours of another '
          '${isMode ? 'mode' : 'primary'} at once', (tester) async {
        Widget page(String label, {bool isOther = false}) => app(
          PmTheme(
            mode: isMode && isOther ? PmMode.dark : PmMode.light,
            primary: !isMode && isOther ? const PmPrimary(red) : null,
            child: PmBadge(label: label, variant: PmBadgeVariant.primary),
          ),
        );
        Color colorOf(String label) => tester
            .renderObject<RenderParagraph>(find.text(label))
            .text
            .style!
            .color!;
        await tester.pumpWidget(page('Old', isOther: true));
        final next = (colorOf('Old'), fillOf(badge));
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(page('Old'));
        final before = (colorOf('Old'), fillOf(badge));
        expect(before.$2, isNot(next.$2));
        await tester.pumpWidget(page('New'));
        await tester.pump(ms60);
        await tester.pumpWidget(page('New', isOther: true));
        for (final label in ['Old', 'New']) {
          expect((colorOf(label), fillOf(badge)), next, reason: label);
        }
        await tester.pumpAndSettle();
      });
    }

    testWidgets('that is the same moves nothing', (tester) async {
      await tester.pumpWidget(app(const PmBadge(label: 'On')));
      await tester.pumpWidget(app(const PmBadge(label: 'On')));
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets(
      'fades in in its place under reduced motion, and the old one is gone at '
      'once',
      (tester) async {
        await tester.pumpWidget(
          app(const PmBadge(label: 'Off'), reduced: true),
        );
        await tester.pumpWidget(
          app(const PmBadge(label: 'Switched on'), reduced: true),
        );
        for (final at in [0, 60]) {
          if (at > 0) await tester.pump(ms60);
          final text = of(tester, 'Switched on');
          expect(text.center, tester.getCenter(badge));
          expect(tester.getSize(badge).width, text.width + 16);
          expect(find.text('Off'), findsNothing);
          expect(seen(tester, 'Switched on'), closeTo(swap(at + 0.0), 0.001));
        }
        await tester.pumpAndSettle();
        expect(seen(tester, 'Switched on'), 1);
      },
    );

    testWidgets(
      'goes on when the user asks for reduced motion, and the old one '
      'is gone',
      (tester) async {
        await tester.pumpWidget(app(const PmBadge(label: 'Off')));
        await tester.pumpWidget(app(const PmBadge(label: 'On')));
        await tester.pump(ms60);
        final before = seen(tester, 'On');
        await tester.pumpWidget(app(const PmBadge(label: 'On'), reduced: true));
        expect(of(tester, 'On').center.dy, tester.getCenter(badge).dy);
        expect(seen(tester, 'On'), closeTo(before, 0.001));
        expect(find.text('Off'), findsNothing);
        await tester.pumpAndSettle();
        expect(seen(tester, 'On'), 1);
      },
    );

    testWidgets('does not move when the text size changes', (tester) async {
      Widget at(double scale) => app(
        MediaQuery(
          data: MediaQueryData(textScaler: TextScaler.linear(scale)),
          child: const PmBadge(label: 'On'),
        ),
      );
      await tester.pumpWidget(at(1));
      await tester.pumpWidget(at(2));
      expect(tester.getSize(badge).width, of(tester, 'On').width + 16);
      expect(tester.hasRunningAnimations, isFalse);
    });
  });

  testWidgets('another variant only fades the colours, in 300 ms', (
    tester,
  ) async {
    await tester.pumpWidget(app(const PmBadge(label: 'On')));
    final text = of(tester, 'On');
    await tester.pumpWidget(
      app(const PmBadge(label: 'On', variant: PmBadgeVariant.primary)),
    );
    expect(find.byType(Text), findsOneWidget);
    Color line() => drawnBy(badge).lastWhere((one) => one.width == 1).color;
    Color label() =>
        DefaultTextStyle.of(tester.element(find.text('On'))).style.color!;
    for (final at in [100, 200]) {
      await tester.pump(const Duration(milliseconds: 100));
      final share = curveAt(motion.curveStandard, at / 300);
      expect(of(tester, 'On'), text);
      expect(
        fillOf(badge)!.r,
        closeTo(
          light.card.r + (light.primaryFill.r - light.card.r) * share,
          0.005,
        ),
      );
      expect(
        label().r,
        closeTo(
          light.mutedForeground.r +
              (light.primaryOn.r - light.mutedForeground.r) * share,
          0.005,
        ),
      );
      expect(line(), isNot(light.primaryOutline));
    }
    await tester.pump(const Duration(milliseconds: 100));
    expect(fillOf(badge), light.primaryFill);
    expect(line(), light.primaryOutline);
    expect(label(), light.primaryOn);
    expect(tester.hasRunningAnimations, isFalse);
  });

  group('loading', () {
    double opacity(WidgetTester tester) => tester
        .widget<Opacity>(
          find.descendant(of: badge, matching: find.byType(Opacity)).first,
        )
        .opacity;

    testWidgets('a Spinner of 12 stands in place of the icon', (tester) async {
      const icon = PmIcon(PmIcons.check);
      const loading = PmBadge(label: 'On', icon: icon, loading: true);
      await tester.pumpWidget(app(loading));
      expect(find.byWidget(icon), findsNothing);
      expect(tester.getSize(ring), const Size(12, 12));
      expect(of(tester, 'On').left - tester.getRect(ring).right, 6);
      // It comes and goes on the spring of the width.
      await tester.pumpWidget(app(const PmBadge(label: 'On', icon: icon)));
      await tester.pumpAndSettle();
      expect(ring, findsNothing);
      expect(find.byWidget(icon), findsOneWidget);
    });

    testWidgets('its opacity goes from 1 to 0.6 and back in 1.6 s', (
      tester,
    ) async {
      await tester.pumpWidget(app(const PmBadge(label: 'On', loading: true)));
      expect(opacity(tester), 1);
      await tester.pump(const Duration(milliseconds: 400));
      expect(opacity(tester), closeTo(0.76, 0.01));
      await tester.pump(const Duration(milliseconds: 400));
      expect(opacity(tester), closeTo(0.6, 0.01));
      await tester.pump(const Duration(milliseconds: 799));
      expect(opacity(tester), closeTo(1, 0.01));
    });

    testWidgets('its opacity stays under reduced motion', (tester) async {
      await tester.pumpWidget(
        app(const PmBadge(label: 'On', loading: true), reduced: true),
      );
      for (var at = 0; at < 4; at++) {
        expect(opacity(tester), 1);
        await tester.pump(const Duration(milliseconds: 400));
      }
    });

    testWidgets('the pulse ends with it, and the label still changes its '
        'place', (tester) async {
      await tester.pumpWidget(app(const PmBadge(label: 'On', loading: true)));
      await tester.pump(const Duration(milliseconds: 800));
      await tester.pumpWidget(app(const PmBadge(label: 'Done')));
      expect(opacity(tester), 1);
      expect(find.text('On'), findsOneWidget, reason: 'it leaves');
      await tester.pumpAndSettle();
      expect(find.text('On'), findsNothing);
    });

    testWidgets('it says the word of the theme', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(const PmBadge(label: 'On', loading: true), words: german),
      );
      expect(announcedAs(tester, 'On').value, 'Lädt');
      await tester.pumpWidget(app(const PmBadge(label: 'On'), words: german));
      expect(announcedAs(tester, 'On').value, '');
      await tester.pumpAndSettle();
      semantics.dispose();
    });
  });

  testWidgets('with live it has the role status and says each text once', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    for (final live in [true, false]) {
      await tester.pumpWidget(app(PmBadge(label: 'On', live: live)));
      await tester.pumpWidget(app(PmBadge(label: 'Off', live: live)));
      // The old text is still seen, and only the new one is heard.
      expect(find.text('On'), findsOneWidget);
      final heard = allAnnounced(tester)
          .map((node) => node.getSemanticsData())
          .where((data) => data.label.isNotEmpty);
      expect(heard.map((data) => data.label), ['Off']);
      expect(
        heard.single.role,
        live ? SemanticsRole.status : SemanticsRole.none,
      );
      await tester.pumpWidget(const SizedBox.shrink());
    }
    semantics.dispose();
  });

  group('with live a phone', () {
    testWidgets('says each new label once, in the frame in which it comes', (
      tester,
    ) async {
      final ear = PhoneEar(tester);
      Widget at(String label, {bool loading = false}) =>
          app(PmBadge(label: label, live: true, loading: loading));
      await ear.show(at('Not connected'));
      await ear.pass();
      // What is there from the start is no news.
      expect([ear.android, ear.ios], [isEmpty, isEmpty]);
      await ear.show(at('Connecting', loading: true));
      expect(ear.android, ['Connecting']);
      expect(ear.ios, ['Connecting']);
      final node = allAnnouncedAs(tester, 'Connecting').single;
      expect(node.role, SemanticsRole.status);
      expect(node.flagsCollection.isLiveRegion, isTrue);
      expect(node.value, 'Loading');
      // What stays is not said again.
      for (var build = 0; build < 3; build++) {
        await ear.show(at('Connecting', loading: build.isEven));
        await ear.pass(frames: 3);
      }
      await ear.show(at('Connected'));
      await ear.show(at('Connecting'));
      await ear.pass();
      const all = ['Connecting', 'Connected', 'Connecting'];
      expect(ear.android, all);
      expect(ear.ios, all);
      ear.dispose();
    });

    testWidgets('says none without it, nor the one that stands there when it '
        'comes', (tester) async {
      final ear = PhoneEar(tester);
      Widget at(String label, {required bool live}) =>
          app(PmBadge(label: label, live: live));
      await ear.show(at('One', live: false));
      await ear.show(at('Two', live: false));
      await ear.show(at('Two', live: true));
      await ear.pass();
      expect([ear.android, ear.ios], [isEmpty, isEmpty]);
      await ear.show(at('Three', live: true));
      await ear.show(at('Four', live: false));
      await ear.show(at('Four', live: true));
      await ear.pass();
      expect(ear.android, ['Three']);
      expect(ear.ios, ['Three']);
      ear.dispose();
    });
  });

  testWidgets('its icon has the size of the contract and the colour of the '
      'label', (tester) async {
    late IconThemeData seen;
    final own = Builder(
      builder: (context) {
        seen = IconTheme.of(context);
        return const SizedBox.square(dimension: 30);
      },
    );
    await tester.pumpWidget(
      app(PmBadge(label: 'On', variant: PmBadgeVariant.success, icon: own)),
    );
    expect(seen.color, light.successText);
    expect(seen.size, 12);
    expect(
      tester.getRect(find.byWidget(own)).size,
      within(distance: 0.001, from: const Size(12, 12)),
    );
  });

  testWidgets('its icon and its Spinner grow with the text', (tester) async {
    Widget twice(Widget child) => app(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2)),
        child: child,
      ),
    );
    await tester.pumpWidget(twice(const PmBadge(label: 'On', loading: true)));
    expect(tester.getSize(ring), const Size(24, 24));
    // A line of 16 is 32 high then.
    expect(tester.getSize(badge).height, 32);
  });

  testWidgets('a long label ends where the room ends', (tester) async {
    await tester.pumpWidget(
      app(
        const SizedBox(
          width: 120,
          child: Center(child: PmBadge(label: 'Only in the project here')),
        ),
      ),
    );
    expect(tester.getSize(badge).width, 120);
    expect(tester.takeException(), isNull);
  });

  testWidgets('where a parent stretches it, it is as wide as its label', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(const SizedBox(width: 400, child: PmBadge(label: 'On'))),
    );
    final text = of(tester, 'On');
    final shown = await shownBy(tester);
    expect(shown.at(text.centerRight + const Offset(4, 0)), light.card);
    expect(shown.at(text.centerRight + const Offset(12, 0)), light.background);
  });

  testWidgets('a change of the mode shows at once', (tester) async {
    await tester.pumpWidget(app(const PmBadge(label: 'On')));
    expect(fillOf(badge), light.card);
    await tester.pumpWidget(app(const PmBadge(label: 'On'), mode: PmMode.dark));
    expect(fillOf(badge), PmColors.dark.card);
  });
}
