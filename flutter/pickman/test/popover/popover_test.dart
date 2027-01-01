// What the cases of design/components/popover.json cannot say.

import 'dart:ui' show SemanticsRole, Tristate;

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/curve.dart';
import 'package:pickman/src/shared/field_scope.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';
import 'package:pickman/src/shared/placed.dart';

import '../shared/stage.dart';
import 'application.dart';

export 'application.dart';

void main() {
  SettingState setting(WidgetTester tester) =>
      tester.state(find.byType(Setting));

  final trigger = button('Settings');

  /// The panel on the screen, as large as it is drawn now.
  Rect panel(WidgetTester tester) => tester.getRect(
    find
        .descendant(
          of: find.byType(Placed),
          matching: find.byType(RepaintBoundary),
        )
        .first,
  );

  double opacity(WidgetTester tester) => tester
      .widget<Opacity>(
        find
            .descendant(of: find.byType(Placed), matching: find.byType(Opacity))
            .first,
      )
      .opacity;

  bool isThere() => find.byType(Placed).evaluate().isNotEmpty;

  /// Lets go on the trigger with a finger, and draws the first frame of what comes.
  Future<void> press(WidgetTester tester, Finder at) async {
    await tester.tap(at);
    await tester.pump();
  }

  Future<void> open(WidgetTester tester) async {
    await press(tester, trigger);
    await tester.pumpAndSettle();
    expect(isThere(), isTrue);
  }

  group('its look', () {
    testWidgets('is that of its contract', (tester) async {
      await tester.pumpWidget(
        page(at(200, 100, Setting(open: true, content: box(100, 40)))),
      );
      await tester.pumpAndSettle();
      final place = panel(tester);
      final under = tester.getRect(trigger);
      expect(place.topLeft, under.bottomLeft + const Offset(0, 8));
      expect(place.size, const Size(132, 72), reason: '16 on each side');
      final [shadow, fill, line, ...] = drawnBy(find.byType(Placed));
      expect(shadow.color, const Color(0x29000000));
      expect(
        shadow.shape.outerRect.size,
        const Size(116, 56),
        reason: 'its spread is 8 less on each side',
      );
      expect([fill.color, fill.width], [light.background, null]);
      expect(fill.shape.blRadiusX, 16);
      expect([line.color, line.width], [light.border, 1.0]);
    });

    testWidgets('is at most 320 wide, and its content wraps', (tester) async {
      await tester.pumpWidget(
        page(at(100, 100, Setting(open: true, content: Text('word ' * 60)))),
      );
      await tester.pumpAndSettle();
      expect(panel(tester).width, 320);
      expect(tester.getSize(find.byType(RichText).last).width, 288);
    });
  });

  group('its movement', () {
    /// The curve `out` at a share of its time.
    double out(double share) => curveAt(PmMotion.base.curveOut, share);

    testWidgets(
      'opens it with opacity in 120 ms, and scale and travel in 200',
      (tester) async {
        await tester.pumpWidget(
          page(at(200, 100, Setting(content: box(168, 68)))),
        );
        final corner = tester.getRect(trigger).bottomLeft + const Offset(0, 8);
        await press(tester, trigger);
        // At the start: 6 nearer to the trigger, from the corner that is nearest to it.
        expect(opacity(tester), 0);
        expect(panel(tester).topLeft, corner - const Offset(0, 6));
        expect(panel(tester).size, const Size(200 * 0.94, 100 * 0.94));
        // In the middle.
        await tester.pump(ms60);
        expect(opacity(tester), closeTo(out(0.5), 1e-6));
        final share = out(0.3);
        expect(
          panel(tester).topLeft.dy,
          closeTo(corner.dy - 6 * (1 - share), 1e-6),
        );
        expect(panel(tester).left, closeTo(corner.dx, 1e-6));
        expect(panel(tester).width, closeTo(200 * (0.94 + 0.06 * share), 1e-6));
        await tester.pump(ms60);
        expect(opacity(tester), 1);
        expect(panel(tester).width, lessThan(200));
        // At the end.
        await tester.pump(ms80);
        expect(panel(tester), corner & const Size(200, 100));
        expect(tester.hasRunningAnimations, isFalse);
      },
    );

    testWidgets('closes it in 120 ms, and away from the trigger', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(at(200, 100, Setting(content: box(168, 68)))),
      );
      await open(tester);
      final corner = panel(tester).topLeft;
      await pressEscape(tester);
      expect(
        [opacity(tester), panel(tester).size],
        [1.0, const Size(200, 100)],
      );
      await tester.pump(ms60);
      final share = out(0.5);
      expect(opacity(tester), closeTo(1 - share, 1e-6));
      expect(panel(tester).top, closeTo(corner.dy + 3 * share, 1e-6));
      expect(panel(tester).width, closeTo(200 * (1 - 0.03 * share), 1e-6));
      await tester.pump(const Duration(milliseconds: 59));
      expect(isThere(), isTrue);
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pump();
      expect(isThere(), isFalse);
      expect(tester.hasRunningAnimations, isFalse);
    });

    for (final (side, align, still, away) in [
      (
        PmPopoverSide.bottom,
        PmPopoverAlign.start,
        Alignment.topLeft,
        const Offset(0, 1),
      ),
      (
        PmPopoverSide.bottom,
        PmPopoverAlign.center,
        Alignment.topCenter,
        const Offset(0, 1),
      ),
      (
        PmPopoverSide.bottom,
        PmPopoverAlign.end,
        Alignment.topRight,
        const Offset(0, 1),
      ),
      (
        PmPopoverSide.top,
        PmPopoverAlign.start,
        Alignment.bottomLeft,
        const Offset(0, -1),
      ),
      (
        PmPopoverSide.right,
        PmPopoverAlign.start,
        Alignment.topLeft,
        const Offset(1, 0),
      ),
      (
        PmPopoverSide.right,
        PmPopoverAlign.end,
        Alignment.bottomLeft,
        const Offset(1, 0),
      ),
      (
        PmPopoverSide.left,
        PmPopoverAlign.center,
        Alignment.centerRight,
        const Offset(-1, 0),
      ),
    ]) {
      testWidgets('goes away from the trigger: ${side.name}, ${align.name}', (
        tester,
      ) async {
        await tester.pumpWidget(
          page(
            at(
              350,
              280,
              Setting(side: side, align: align, content: box(68, 48)),
            ),
          ),
        );
        await press(tester, trigger);
        final start = still.withinRect(panel(tester));
        await tester.pumpAndSettle();
        final end = still.withinRect(panel(tester));
        expect(end - start, within(distance: 1e-6, from: away * 6));
      });
    }

    testWidgets('counts from the side where it really stands', (tester) async {
      await tester.pumpWidget(
        page(at(200, 540, Setting(content: box(68, 68)))),
      );
      await press(tester, trigger);
      final start = panel(tester).bottomLeft;
      await tester.pumpAndSettle();
      final end = panel(tester).bottomLeft;
      expect(end.dy, tester.getRect(trigger).top - 8);
      expect(end - start, within(distance: 1e-6, from: const Offset(0, -6)));
    });

    testWidgets('turns round when it opens again on its way out', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(at(200, 100, Setting(content: box(168, 68)))),
      );
      await open(tester);
      final top = panel(tester).top;
      setting(tester).set(open: false);
      await tester.pump();
      await tester.pump(ms40);
      final (shown, place) = (opacity(tester), panel(tester));
      expect(shown, inExclusiveRange(0, 1));
      expect(place.top, greaterThan(top));

      setting(tester).set(open: true);
      await tester.pump();
      expect([opacity(tester), panel(tester)], [shown, place]);
      await tester.pump(ms60);
      expect(opacity(tester), closeTo(shown + (1 - shown) * out(0.5), 1e-6));
      expect(
        panel(tester).top,
        closeTo(top + (place.top - top) * (1 - out(0.3)), 1e-6),
      );
      await tester.pumpAndSettle();
      expect(panel(tester).topLeft, Offset(200, top));
    });

    testWidgets('under reduced motion it is only its opacity', (tester) async {
      await tester.pumpWidget(
        page(at(200, 100, Setting(content: box(168, 68))), reduced: true),
      );
      await press(tester, trigger);
      expect(opacity(tester), 0);
      expect(panel(tester).size, const Size(200, 100));
      await tester.pump(ms60);
      expect(opacity(tester), closeTo(out(0.5), 1e-6));
      await tester.pumpAndSettle();
      expect(opacity(tester), 1);
    });

    testWidgets('has the setting of the frame in which it opens', (
      tester,
    ) async {
      Widget show({required bool open, required bool reduced}) => page(
        at(
          200,
          100,
          PmPopover(
            open: open,
            trigger: const PmButton(label: 'Settings'),
            label: 'Settings panel',
            content: box(168, 68),
          ),
        ),
        reduced: reduced,
      );
      await tester.pumpWidget(show(open: false, reduced: true));
      await tester.pumpWidget(show(open: true, reduced: false));
      expect(panel(tester).size, const Size(200 * 0.94, 100 * 0.94));
      await tester.pumpAndSettle();
      expect(panel(tester).size, const Size(200, 100));
      await tester.pumpWidget(show(open: false, reduced: true));
      await tester.pump(ms60);
      expect(opacity(tester), inExclusiveRange(0, 1));
      expect(panel(tester).width, 200 * 0.97, reason: 'at its end at once');
    });

    testWidgets('jumps to its place when reduced motion comes on the way', (
      tester,
    ) async {
      Widget show({required bool reduced}) =>
          page(at(200, 100, Setting(content: box(168, 68))), reduced: reduced);
      await tester.pumpWidget(show(reduced: false));
      await press(tester, trigger);
      await tester.pump(ms60);
      final shown = opacity(tester);
      expect(panel(tester).width, lessThan(200));
      await tester.pumpWidget(show(reduced: true));
      expect(panel(tester).size, const Size(200, 100));
      expect(opacity(tester), shown);
      await tester.pump(const Duration(milliseconds: 30));
      expect(opacity(tester), closeTo(out(0.75), 1e-6));
      await tester.pumpAndSettle();
      expect(opacity(tester), 1);
    });
  });

  group('while it leaves', () {
    testWidgets('it takes no input and is not announced', (tester) async {
      final semantics = tester.ensureSemantics();
      final pressed = <String>[];
      await tester.pumpWidget(
        page(at(200, 100, Setting(content: Beside('Inside', pressed)))),
      );
      await open(tester);
      expect(allAnnouncedAs(tester, 'Settings panel'), hasLength(1));
      final inside = tester.getCenter(button('Inside'));
      setting(tester).set(open: false);
      await tester.pump();
      await tester.pump(ms40);
      expect(isThere(), isTrue);
      await tester.tapAt(inside);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(pressed, isEmpty);
      expect(allAnnouncedAs(tester, 'Settings panel'), isEmpty);
      expect(allAnnouncedAs(tester, 'Inside'), isEmpty);
      semantics.dispose();
    });

    testWidgets('also a panel that cannot give the focus back takes no key', (
      tester,
    ) async {
      final pressed = <String>[];
      await tester.pumpWidget(
        page(
          at(
            200,
            100,
            Setting(hasTrigger: false, content: Beside('Inside', pressed)),
          ),
        ),
      );
      await letOpen(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(pressed, ['Inside']);
      setting(tester).set(open: false);
      await tester.pump();
      await tester.pump(ms16);
      expect(isThere(), isTrue);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(pressed, ['Inside']);
    });

    testWidgets('the page under it can be pressed', (tester) async {
      final pressed = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: box(100, 40)),
              Beside('Other', pressed),
            ],
          ),
        ),
      );
      await open(tester);
      await pressEscape(tester);
      await tester.pump(ms40);
      expect(isThere(), isTrue);
      await tester.tap(button('Other'), warnIfMissed: false);
      expect(pressed, ['Other']);
    });

    testWidgets('also beside a small control, in its press area', (
      tester,
    ) async {
      final pressed = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: box(100, 40)),
              const SizedBox(height: 200),
              Beside('Small', pressed, size: PmButtonSize.sm),
            ],
          ),
        ),
      );
      await open(tester);
      await pressEscape(tester);
      await tester.pump(ms40);
      expect(isThere(), isTrue);
      await tester.tapAt(
        tester.getRect(button('Small')).bottomCenter + const Offset(0, 3),
      );
      expect(pressed, ['Small']);
    });
  });

  group('its place', () {
    testWidgets('follows the trigger while the page scrolls', (tester) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await tester.pumpWidget(
        page(
          SingleChildScrollView(
            controller: scroll,
            child: SizedBox(
              height: 2000,
              child: at(200, 300, Setting(content: box(100, 40))),
            ),
          ),
        ),
      );
      await open(tester);
      expect(panel(tester).top, tester.getRect(trigger).bottom + 8);
      // By a finger outside, which closes nothing.
      final finger = await tester.startGesture(const Offset(600, 500));
      for (var step = 0; step < 5; step++) {
        await finger.moveBy(const Offset(0, -30));
        await tester.pump();
        expect(
          panel(tester).topLeft,
          tester.getRect(trigger).bottomLeft + const Offset(0, 8),
          reason: 'in the same frame',
        );
      }
      expect(scroll.offset, greaterThan(100));
      await finger.up();
      await tester.pumpAndSettle();
      expect(setting(tester).told, [true]);
      // Also when its trigger leaves the window.
      scroll.jumpTo(600);
      await tester.pump();
      expect(tester.getRect(trigger).bottom, lessThan(0));
      expect(panel(tester).top, tester.getRect(trigger).bottom + 8);
      expect(setting(tester).told, [true]);
      expect(setting(tester).open, isTrue);
    });

    testWidgets('follows when the window changes and when the page does', (
      tester,
    ) async {
      sizeWindow(tester, const Size(800, 600));
      final above = ValueNotifier(20.0);
      addTearDown(above.dispose);
      await tester.pumpWidget(
        page(
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                ValueListenableBuilder(
                  valueListenable: above,
                  builder: (_, height, _) => SizedBox(height: height),
                ),
                Setting(content: box(100, 40)),
              ],
            ),
          ),
        ),
      );
      await open(tester);
      void isBelow() => expect(
        panel(tester).topLeft,
        tester.getRect(trigger).bottomLeft + const Offset(0, 8),
      );
      isBelow();
      tester.view.physicalSize = const Size(600, 400);
      await tester.pump();
      expect(tester.getRect(trigger).left, lessThan(300));
      isBelow();
      above.value = 90;
      await tester.pump();
      isBelow();
    });

    testWidgets('goes to the other side near the edge, and moves upwards', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(at(700, 550, Setting(content: box(168, 68)))),
      );
      await open(tester);
      final under = tester.getRect(trigger);
      expect(panel(tester).bottom, under.top - 8);
      expect(panel(tester).right, 792, reason: '8 from the edge');
    });

    testWidgets('has the start of the text at the right in Arabic', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(
          at(400, 100, Setting(content: box(168, 68))),
          direction: TextDirection.rtl,
        ),
      );
      await press(tester, trigger);
      final corner = panel(tester).topRight;
      await tester.pumpAndSettle();
      expect(
        panel(tester).topRight,
        tester.getRect(trigger).bottomRight + const Offset(0, 8),
      );
      expect(panel(tester).right, closeTo(corner.dx, 1e-6));
    });

    testWidgets('scrolls inside what does not fit', (tester) async {
      sizeWindow(tester, const Size(600, 300));
      await tester.pumpWidget(
        page(
          at(
            100,
            100,
            Setting(
              content: Column(
                children: [
                  for (var rule = 1; rule <= 9; rule++)
                    PmButton(label: 'Rule $rule'),
                ],
              ),
            ),
          ),
        ),
      );
      await open(tester);
      final under = tester.getRect(trigger);
      expect(panel(tester).top, under.bottom + 8);
      expect(panel(tester).bottom, 292);
      // The keyboard brings the last one into view.
      for (var rule = 2; rule <= 9; rule++) {
        await tab(tester);
      }
      await tester.pumpAndSettle();
      expect(tester.getRect(button('Rule 9')).bottom, lessThanOrEqualTo(292));
      await tester.dragFrom(panel(tester).center, const Offset(0, 300));
      expect(setting(tester).told, [true]);
    });

    testWidgets('ends above the keyboard on the screen', (tester) async {
      sizeWindow(tester, const Size(400, 800));
      await tester.pumpWidget(
        page(at(100, 400, Setting(content: box(100, 168)))),
      );
      await open(tester);
      final under = tester.getRect(trigger);
      expect(panel(tester).top, under.bottom + 8);
      tester.view.viewInsets = const FakeViewPadding(bottom: 200);
      await tester.pump();
      expect(panel(tester).bottom, under.top - 8);
      // Nor is there enough above: it takes the larger room, which ends 8 above the keyboard.
      tester.view.physicalSize = const Size(400, 640);
      tester.view.viewInsets = const FakeViewPadding(bottom: 100);
      await tester.pumpWidget(
        page(at(100, 100, Setting(key: UniqueKey(), content: box(100, 700)))),
      );
      await open(tester);
      expect(panel(tester).bottom, 640 - 100 - 8);
    });

    testWidgets('stays above the keyboard when that covers its trigger, and '
        'scrolls there', (tester) async {
      sizeWindow(tester, const Size(400, 800));
      tester.view.viewInsets = const FakeViewPadding(bottom: 300);
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await tester.pumpWidget(
        page(
          SingleChildScrollView(
            controller: scroll,
            child: SizedBox(
              height: 3000,
              child: at(100, 900, Setting(open: true, content: box(100, 120))),
            ),
          ),
        ),
      );
      scroll.jumpTo(200);
      await tester.pumpAndSettle();
      expect(tester.getRect(trigger).top, 700);
      expect(panel(tester).size.height, 152);
      expect(panel(tester).bottom, 500 - 8);
      // It has only 84 there.
      tester.view.viewInsets = const FakeViewPadding(bottom: 700);
      await tester.pump();
      expect(panel(tester).top, 8);
      expect(panel(tester).bottom, 100 - 8);
      // Where the page has scrolled the trigger away, the panel is with it.
      scroll.jumpTo(50);
      await tester.pump();
      expect(tester.getRect(trigger).top, 850);
      expect(panel(tester).bottom, 850 - 8);
      expect(setting(tester).told, isEmpty);
    });

    testWidgets('stands over a trigger that leaves no room, where its controls '
        'can be seen', (tester) async {
      // A trigger that is as high as the window, and one that leaves the 8 to each edge.
      for (final (height, top) in [(400.0, 0.0), (384.0, 8.0)]) {
        for (final side in [PmPopoverSide.bottom, PmPopoverSide.top]) {
          sizeWindow(tester, const Size(600, 400));
          final told = <String>[];
          await tester.pumpWidget(
            page(
              at(
                100,
                top,
                PmPopover(
                  open: true,
                  trigger: SizedBox(
                    height: height,
                    child: const PmButton(label: 'Settings'),
                  ),
                  label: 'Settings panel',
                  side: side,
                  content: Beside('Reset', told),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          // The Button of 48 with its paddings of 16.
          final isAbove = side == PmPopoverSide.top;
          expect(panel(tester).top, isAbove ? 8 : 400 - 8 - 80);
          expect(panel(tester).height, 80);
          await tester.tap(button('Reset'));
          expect(told, ['Reset']);
          await tester.pumpWidget(const SizedBox());
        }
      }
    });

    testWidgets('keeps 8 to both edges while a piece of a trigger can be seen '
        'that leaves no room', (tester) async {
      sizeWindow(tester, const Size(390, 120));
      for (final (left, right) in [(384.0, 382.0), (300.0, 382.0)]) {
        for (final side in [PmPopoverSide.bottom, PmPopoverSide.top]) {
          await tester.pumpWidget(
            page(
              at(
                left,
                8,
                PmPopover(
                  open: true,
                  trigger: const SizedBox(
                    width: 100,
                    height: 104,
                    child: PmButton(label: 'Settings'),
                  ),
                  label: 'Settings panel',
                  side: side,
                  content: const SizedBox(width: 128, height: 48),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          final Rect(left: from, right: to, :top, :bottom) = panel(tester);
          expect((from, to), (right - 160, right));
          final isAbove = side == PmPopoverSide.top;
          expect((top, bottom), isAbove ? (8, 88) : (32, 112));
          await tester.pumpWidget(const SizedBox());
        }
      }
    });

    testWidgets('changes at once with the size of its content', (tester) async {
      final height = ValueNotifier(40.0);
      addTearDown(height.dispose);
      await tester.pumpWidget(
        page(
          at(
            200,
            400,
            Setting(
              side: PmPopoverSide.top,
              content: ValueListenableBuilder(
                valueListenable: height,
                builder: (_, height, _) => box(100, height),
              ),
            ),
          ),
        ),
      );
      await open(tester);
      final bottom = panel(tester).bottom;
      expect(panel(tester).height, 72);
      height.value = 140;
      await tester.pump();
      expect([panel(tester).height, panel(tester).bottom], [172, bottom]);
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);
    });
  });

  group('a press outside', () {
    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      group('by ${kind.name}', () {
        testWidgets('closes it and presses no other Button', (tester) async {
          final pressed = <String>[];
          await tester.pumpWidget(
            page(
              Column(
                children: [
                  Setting(content: box(100, 40)),
                  const SizedBox(height: 200),
                  Beside('Other', pressed),
                ],
              ),
            ),
          );
          await open(tester);
          final other = button('Other');
          final pointer = await tester.startGesture(
            tester.getCenter(other),
            kind: kind,
          );
          await tester.pumpAndSettle();
          expect(
            fillOf(other),
            isNot(light.primaryPressed),
            reason: 'it does not look pressed either',
          );
          await pointer.up();
          await tester.pumpAndSettle();
          expect(isThere(), isFalse);
          expect(pressed, isEmpty);
          expect(setting(tester).told, [true, false]);
          // The next one is a press like any other.
          await tester.tap(other, kind: kind);
          expect(pressed, ['Other']);
        });

        testWidgets('is not brought to a small control beside it', (
          tester,
        ) async {
          final pressed = <String>[];
          await tester.pumpWidget(
            page(
              Column(
                children: [
                  Setting(content: box(100, 40)),
                  const SizedBox(height: 200),
                  Beside('Small', pressed, size: PmButtonSize.sm),
                ],
              ),
            ),
          );
          final beside =
              tester.getRect(button('Small')).bottomCenter + const Offset(0, 3);
          await tester.tapAt(beside, kind: kind);
          expect(pressed, ['Small'], reason: 'its press area reaches there');
          await open(tester);
          await tester.tapAt(beside, kind: kind);
          await tester.pumpAndSettle();
          expect(pressed, ['Small']);
          expect(isThere(), isFalse);
        });

        testWidgets('on its trigger closes it, and does not open it again', (
          tester,
        ) async {
          await tester.pumpWidget(
            page(Center(child: Setting(content: box(100, 40)))),
          );
          await open(tester);
          await tester.tap(trigger, kind: kind);
          await tester.pumpAndSettle();
          expect(isThere(), isFalse);
          expect(setting(tester).told, [true, false]);
        });

        testWidgets('inside it, beside its controls, does nothing', (
          tester,
        ) async {
          final pressed = <String>[];
          await tester.pumpWidget(
            page(
              Stack(
                children: [
                  // Under the panel.
                  Positioned(
                    left: 100,
                    top: 150,
                    child: Beside('Under', pressed),
                  ),
                  at(100, 100, Setting(content: box(200, 100))),
                ],
              ),
            ),
          );
          await open(tester);
          expect(
            panel(tester).contains(tester.getCenter(button('Under'))),
            isTrue,
          );
          await tester.tapAt(tester.getCenter(button('Under')), kind: kind);
          await tester.pumpAndSettle();
          expect([isThere(), pressed], [isTrue, isEmpty]);
        });
      });
    }

    testWidgets('means nothing to a detector of the application either', (
      tester,
    ) async {
      final heard = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: box(100, 40)),
              const SizedBox(height: 200),
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => heard.add('tap'),
                onLongPress: () => heard.add('long press'),
                child: const SizedBox(
                  key: ValueKey('field'),
                  width: 200,
                  height: 60,
                ),
              ),
            ],
          ),
        ),
      );
      final field = find.byKey(const ValueKey('field'));
      await open(tester);
      await tester.tap(field, warnIfMissed: false);
      await tester.pumpAndSettle();
      expect([heard, isThere()], [isEmpty, isFalse]);
      await open(tester);
      await tester.longPress(field, warnIfMissed: false);
      await tester.pumpAndSettle();
      expect([heard, isThere()], [isEmpty, isFalse]);
      await tester.longPress(field, warnIfMissed: false);
      expect(heard, ['long press']);
    });

    testWidgets('is also one that moves over a Button before it lifts', (
      tester,
    ) async {
      final pressed = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: box(100, 40)),
              const SizedBox(height: 200),
              Beside('A Button with a long label', pressed),
            ],
          ),
        ),
      );
      await open(tester);
      final finger = await tester.startGesture(
        tester.getRect(button('A Button with a long label')).centerLeft +
            const Offset(10, 0),
      );
      await finger.moveBy(const Offset(60, 0));
      await finger.up();
      await tester.pumpAndSettle();
      expect([pressed, isThere()], [isEmpty, isFalse]);
    });

    testWidgets('gives the focus back to the trigger, without its line', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(Center(child: Setting(content: const Controls()))),
      );
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(ringOf(button('Reset')), isNotNull);
      await tester.tapAt(const Offset(5, 5), kind: PointerDeviceKind.mouse);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(ringOf(trigger), isNull);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(setting(tester).told, [true, false, true]);
    });

    testWidgets('gives it back from a text field, which lets go of it first', (
      tester,
    ) async {
      final text = TextEditingController();
      final field = FocusNode();
      final home = FocusNode();
      addTearDown(text.dispose);
      addTearDown(field.dispose);
      addTearDown(home.dispose);
      await tester.pumpWidget(
        page(
          Center(
            child: Setting(
              focusNode: home,
              content: EditableText(
                controller: text,
                focusNode: field,
                style: const TextStyle(fontSize: 14),
                cursorColor: light.foreground,
                backgroundCursorColor: light.foreground,
              ),
            ),
          ),
        ),
      );
      await open(tester);
      expect(field.hasPrimaryFocus, isTrue);
      await tester.tapAt(const Offset(5, 5), kind: PointerDeviceKind.mouse);
      await tester.pumpAndSettle();
      expect(home.hasPrimaryFocus, isTrue);
    });
  });

  group('Back', () {
    testWidgets('closes it and stays on the page', (tester) async {
      final navigator = GlobalKey<NavigatorState>();
      await tester.pumpWidget(page(const SizedBox(), navigator: navigator));
      navigator.currentState!.push(
        PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) =>
              Center(child: Setting(content: box(100, 40))),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      expect(await tester.binding.handlePopRoute(), isTrue);
      await tester.pumpAndSettle();
      expect([isThere(), trigger.evaluate().length], [isFalse, 1]);
      expect(setting(tester).told, [true, false]);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(trigger, findsNothing);
    });

    testWidgets('closes it on a page of a Navigator in a page', (tester) async {
      sizeWindow(tester, const Size(800, 600));
      final inner = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        page(
          Align(
            alignment: Alignment.topLeft,
            child: SizedBox(
              width: 300,
              height: 120,
              child: NavigatorPopHandler<Object?>(
                onPopWithResult: (_) => inner.currentState!.maybePop(),
                child: Navigator(
                  key: inner,
                  onGenerateRoute: (_) => PageRouteBuilder<void>(
                    pageBuilder: (_, _, _) => const SizedBox(),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      inner.currentState!.push(
        PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) => at(20, 60, Setting(content: box(100, 140))),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      // The window is that of the application, and not the piece that the inner Navigator has.
      expect(panel(tester).top, tester.getRect(trigger).bottom + 8);
      expect(panel(tester).height, 172);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect([isThere(), trigger.evaluate().length], [isFalse, 1]);
      expect(setting(tester).told, [true, false]);
    });

    // The Back that closes the panel is told to the application too, with `didPop` false.
    testWidgets('reaches the NavigatorPopHandler around it, whose maybePop '
        'leaves the only page', (tester) async {
      final inner = GlobalKey<NavigatorState>();
      var asked = 0;
      await tester.pumpWidget(
        page(
          NavigatorPopHandler<Object?>(
            onPopWithResult: (_) {
              asked++;
              // A `pop` would take the page of the Popover along.
              inner.currentState!.maybePop();
            },
            child: Navigator(
              key: inner,
              onGenerateRoute: (_) => PageRouteBuilder<void>(
                transitionDuration: Duration.zero,
                pageBuilder: (_, _, _) =>
                    Center(child: Setting(content: box(100, 40))),
              ),
            ),
          ),
        ),
      );
      await open(tester);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(asked, 1);
      expect(isThere(), isFalse);
      expect(setting(tester).told, [true, false]);
      expect(trigger, findsOneWidget);
    });

    testWidgets('reaches every PopScope of its page, and none of another one', (
      tester,
    ) async {
      final navigator = GlobalKey<NavigatorState>();
      final asked = <(String, bool)>[];
      Widget scope(String name, Widget child) => PopScope<Object?>(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) => asked.add((name, didPop)),
        child: child,
      );
      await tester.pumpWidget(
        page(scope('home', const SizedBox()), navigator: navigator),
      );
      navigator.currentState!.push(
        PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) => scope(
            'around',
            Column(
              children: [
                Setting(content: box(100, 40)),
                scope('beside', const SizedBox()),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(trigger, findsOneWidget);
      expect(asked, unorderedEquals([('around', false), ('beside', false)]));
    });

    testWidgets('closes only the topmost of two', (tester) async {
      await tester.pumpWidget(
        page(
          Center(
            child: Setting(
              name: 'Outer',
              open: true,
              content: Setting(open: true, content: box(50, 50)),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsNWidgets(2));
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
    });

    /// What the application tells Android of whether it wants to hear of Back.
    List<Object?> heardByAndroid(WidgetTester tester) {
      final said = <Object?>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'SystemNavigator.setFrameworkHandlesBack') {
            said.add(call.arguments);
          }
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      return said;
    }

    testWidgets('is not asked for any more when an open one is taken out of an '
        'application without a Navigator', (tester) async {
      final said = heardByAndroid(tester);
      Widget show(int popovers) => PmTheme(
        child: WidgetsApp(
          color: light.background,
          builder: (_, _) => Overlay.wrap(
            child: Column(
              children: [
                for (var one = 0; one < popovers; one++)
                  Setting(open: true, content: box(100, 40)),
              ],
            ),
          ),
        ),
      );
      await tester.pumpWidget(show(2));
      await tester.pumpAndSettle();
      expect(said.toSet(), {true});
      said.clear();
      await tester.pumpWidget(show(1));
      await tester.pumpAndSettle();
      expect(said, isNot(contains(false)), reason: 'one is still open');
      await tester.pumpWidget(show(0));
      await tester.pumpAndSettle();
      expect(said.lastOrNull, isFalse);
    });

    testWidgets('closes it in an application without a Navigator', (
      tester,
    ) async {
      final said = heardByAndroid(tester);
      await tester.pumpWidget(
        PmTheme(
          child: WidgetsApp(
            color: light.background,
            builder: (_, _) => Overlay.wrap(
              child: Center(child: Setting(content: box(100, 40))),
            ),
          ),
        ),
      );
      await open(tester);
      expect(said, [true], reason: 'Android has to ask the application');
      expect(await tester.binding.handlePopRoute(), isTrue);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(said, [true, false]);
      expect(await tester.binding.handlePopRoute(), isFalse);
    });
  });

  group('the focus', () {
    /// Two Buttons around the trigger.
    Widget three(List<String> pressed, {Widget content = const Controls()}) =>
        page(
          Column(
            children: [
              Beside('Before', pressed),
              Setting(content: content),
              const SizedBox(height: 200),
              Beside('After', pressed),
            ],
          ),
        );

    String? focused(WidgetTester tester) => focusedLabel(tester);

    testWidgets('goes in with a press too, and shows its line only for a key', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(three([]));
      await open(tester);
      expect(focused(tester), 'Reset');
      expect(ringOf(button('Reset')), isNull);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(focused(tester), 'Settings');
      expect(ringOf(trigger), isNotNull, reason: 'a key brought it back');
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pumpAndSettle();
      expect(ringOf(button('Reset')), isNotNull);
      semantics.dispose();
    });

    testWidgets('goes from the last control to what follows the trigger', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(three([]));
      await open(tester);
      await tab(tester);
      expect(focused(tester), 'Apply');
      expect(isThere(), isTrue);
      await tab(tester);
      expect(focused(tester), 'After');
      expect(setting(tester).told, [true, false]);
      await tester.pumpAndSettle();
      expect([isThere(), focused(tester)], [isFalse, 'After']);
      expect(ringOf(button('After')), isNotNull);
      semantics.dispose();
    });

    testWidgets('goes from the first control back to the trigger', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(three([]));
      await open(tester);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect([isThere(), focused(tester)], [isFalse, 'Settings']);
      expect(setting(tester).told, [true, false]);
      semantics.dispose();
    });

    testWidgets('is taken by a panel without a control, which shows no line', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(three([], content: box(100, 40)));
      await tab(tester);
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(focused(tester), 'Settings panel');
      expect(ringOf(find.byType(Placed)), isNull);
      await tab(tester);
      expect(focused(tester), 'After');
      expect(setting(tester).told, [true, false]);
      semantics.dispose();
    });

    testWidgets('stays where the application puts it when that closes it', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final other = FocusNode();
      addTearDown(other.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              const Setting(),
              PmButton(label: 'Elsewhere', focusNode: other),
            ],
          ),
        ),
      );
      await open(tester);
      setting(tester).set(open: false);
      other.requestFocus();
      await tester.pumpAndSettle();
      expect(focused(tester), 'Elsewhere');
      expect(setting(tester).told, [true], reason: 'it did so itself');
      semantics.dispose();
    });

    testWidgets('goes back when the application closes it', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(three([]));
      await open(tester);
      setting(tester).set(open: false);
      await tester.pumpAndSettle();
      expect(focused(tester), 'Settings');
      expect(setting(tester).told, [true]);
      semantics.dispose();
    });

    testWidgets('stays in the panel when the control that has it goes', (
      tester,
    ) async {
      final hasReset = ValueNotifier(true);
      addTearDown(hasReset.dispose);
      await tester.pumpWidget(
        three(
          [],
          content: ValueListenableBuilder(
            valueListenable: hasReset,
            builder: (_, hasReset, _) => Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (hasReset) const PmButton(key: ValueKey(1), label: 'Reset'),
                const PmButton(key: ValueKey(2), label: 'Apply'),
              ],
            ),
          ),
        ),
      );
      final semantics = tester.ensureSemantics();
      await open(tester);
      hasReset.value = false;
      await tester.pumpAndSettle();
      await tab(tester);
      expect(focused(tester), 'Apply');
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect([isThere(), focused(tester)], [isFalse, 'Settings']);
      semantics.dispose();
    });
  });

  group('Escape', () {
    testWidgets('closes it wherever the focus is', (tester) async {
      final other = FocusNode();
      addTearDown(other.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: box(100, 40)),
              PmButton(label: 'Elsewhere', focusNode: other),
            ],
          ),
        ),
      );
      await open(tester);
      other.requestFocus();
      await tester.pump();
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(other.hasPrimaryFocus, isTrue);
    });

    testWidgets('closes it and not the dialog that it stands in', (
      tester,
    ) async {
      final navigator = GlobalKey<NavigatorState>();
      await tester.pumpWidget(page(const SizedBox(), navigator: navigator));
      navigator.currentState!.push(
        RawDialogRoute<void>(
          barrierDismissible: true,
          barrierLabel: 'Close',
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) =>
              Center(child: Setting(content: box(100, 40))),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect([isThere(), trigger.evaluate().length], [isFalse, 1]);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(trigger, findsNothing);
    });

    testWidgets('goes to a dialog of the application that lies over it', (
      tester,
    ) async {
      final navigator = GlobalKey<NavigatorState>();
      final pressed = <String>[];
      await tester.pumpWidget(
        page(
          Center(child: Setting(content: box(100, 40))),
          navigator: navigator,
        ),
      );
      await open(tester);
      navigator.currentState!.push(
        RawDialogRoute<void>(
          barrierDismissible: true,
          barrierLabel: 'Close',
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) =>
              at(10, 10, Beside('In the dialog', pressed)),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(button('In the dialog'));
      expect(pressed, ['In the dialog']);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(button('In the dialog'), findsNothing);
      expect(
        [isThere(), setting(tester).told],
        [
          isTrue,
          [true],
        ],
      );
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
    });

    testWidgets('held down closes one of two', (tester) async {
      await tester.pumpWidget(
        page(
          Center(
            child: Setting(
              name: 'Outer',
              open: true,
              content: Setting(open: true, content: box(50, 50)),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      await tester.sendKeyRepeatEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsOneWidget);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);
    });
  });

  group('a panel in a panel', () {
    final outer = find.byWidgetPredicate(
      (one) => one is Setting && one.name == 'Outer',
    );
    final inner = find.byWidgetPredicate(
      (one) => one is Setting && one.name == 'Inner',
    );
    late List<String> pressed;

    Future<void> openBoth(WidgetTester tester) async {
      pressed = [];
      await tester.pumpWidget(
        page(
          at(
            100,
            50,
            Setting(
              name: 'Outer',
              content: Column(
                children: [
                  Beside('In the outer', pressed),
                  Setting(name: 'Inner', content: Beside('Deep', pressed)),
                ],
              ),
            ),
          ),
        ),
      );
      await tester.tap(button('Outer'));
      await tester.pumpAndSettle();
      await tester.tap(button('Inner'));
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsNWidgets(2));
    }

    List<List<bool>> told(WidgetTester tester) => [
      for (final one in [outer, inner])
        if (one.evaluate().isNotEmpty) tester.state<SettingState>(one).told,
    ];

    testWidgets('belongs to it: a press in the inner one closes neither', (
      tester,
    ) async {
      await openBoth(tester);
      await tester.tap(button('Deep'));
      await tester.pumpAndSettle();
      expect(pressed, ['Deep']);
      expect(told(tester), [
        [true],
        [true],
      ]);
    });

    testWidgets('one press outside closes the inner one, the next the outer', (
      tester,
    ) async {
      await openBoth(tester);
      await tester.tapAt(const Offset(700, 500));
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsOneWidget);
      expect(told(tester), [
        [true],
        [true, false],
      ]);
      await tester.tapAt(const Offset(700, 500));
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
    });

    testWidgets('a press in the outer one closes the inner one only', (
      tester,
    ) async {
      await openBoth(tester);
      await tester.tap(button('In the outer'), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(pressed, isEmpty);
      expect(find.byType(Placed), findsOneWidget);
    });

    testWidgets('Escape closes the inner one and gives the focus back in the '
        'outer one', (tester) async {
      final semantics = tester.ensureSemantics();
      await openBoth(tester);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(find.byType(Placed), findsOneWidget);
      expect(focusedLabel(tester), 'Inner');
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect([isThere(), focusedLabel(tester)], [isFalse, 'Outer']);
      semantics.dispose();
    });

    testWidgets('goes with it when the outer one closes', (tester) async {
      await openBoth(tester);
      tester.state<SettingState>(outer).set(open: false);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(panelStack.panels, isEmpty);
    });
  });

  group('when its trigger goes', () {
    testWidgets('it closes in its place, says so once and leaves the focus '
        'alone', (tester) async {
      final semantics = tester.ensureSemantics();
      final setting = GlobalKey<SettingState>();
      Widget show({required bool hasTrigger}) => page(
        Column(
          children: [
            const PmButton(label: 'Before'),
            Setting(
              key: setting,
              hasTrigger: hasTrigger,
              content: box(100, 40),
            ),
          ],
        ),
      );
      await tester.pumpWidget(show(hasTrigger: true));
      await open(tester);
      final place = panel(tester).topLeft;
      await tester.pumpWidget(show(hasTrigger: false));
      await tester.pump();
      expect(isThere(), isTrue);
      expect(panel(tester).topLeft, within(distance: 4, from: place));
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      expect(setting.currentState!.told, [true, false]);
      expect(focusedLabel(tester), isNot('Settings panel'));
      // It can be opened again, also with what is no control.
      setting.currentState!.set(open: true);
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
      semantics.dispose();
    });

    testWidgets('also when the application does not follow', (tester) async {
      final setting = GlobalKey<SettingState>();
      Widget show({required bool hasTrigger}) => page(
        Center(
          child: Setting(
            key: setting,
            open: true,
            takes: false,
            hasTrigger: hasTrigger,
          ),
        ),
      );
      await tester.pumpWidget(show(hasTrigger: true));
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
      await tester.pumpWidget(show(hasTrigger: false));
      await tester.pumpAndSettle();
      expect(
        [isThere(), setting.currentState!.told],
        [
          isFalse,
          [false],
        ],
      );
      // It still wants it open, so it is there again with the trigger.
      await tester.pumpWidget(show(hasTrigger: true));
      await tester.pumpAndSettle();
      expect(
        [isThere(), setting.currentState!.told],
        [
          isTrue,
          [false],
        ],
      );
    });

    testWidgets('it stays when another control takes its place at once', (
      tester,
    ) async {
      Widget show(Key key) => page(
        Center(
          child: PmPopover(
            open: true,
            onOpenChange: (_) => fail('nobody closed it'),
            trigger: PmButton(key: key, label: 'Settings'),
            label: 'Settings panel',
            content: box(100, 40),
          ),
        ),
      );
      await tester.pumpWidget(show(const ValueKey(1)));
      await tester.pumpAndSettle();
      await tester.pumpWidget(show(const ValueKey(2)));
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
    });

    testWidgets('with the whole Popover, it says so once', (tester) async {
      final told = <bool>[];
      Widget show({required bool isShown}) => page(
        Center(
          child: isShown
              ? PmPopover(
                  open: true,
                  onOpenChange: told.add,
                  trigger: const PmButton(label: 'Settings'),
                  label: 'Settings panel',
                  content: box(100, 40),
                )
              : const SizedBox(),
        ),
      );
      await tester.pumpWidget(show(isShown: true));
      await tester.pumpAndSettle();
      await tester.pumpWidget(show(isShown: false));
      await tester.pump();
      expect(
        [isThere(), told],
        [
          isFalse,
          [false],
        ],
      );
      expect(panelStack.panels, isEmpty);
    });

    testWidgets('with all that holds it, nobody is left to be told', (
      tester,
    ) async {
      await tester.pumpWidget(page(const Center(child: Setting(open: true))));
      await tester.pumpAndSettle();
      final state = setting(tester);
      await tester.pumpWidget(page(const SizedBox()));
      await tester.pump();
      expect(state.told, isEmpty);
      expect(panelStack.panels, isEmpty);
    });

    testWidgets('with its page, which the user leaves', (tester) async {
      final navigator = GlobalKey<NavigatorState>();
      await tester.pumpWidget(page(const SizedBox(), navigator: navigator));
      navigator.currentState!.push(
        PageRouteBuilder<void>(
          reverseTransitionDuration: const Duration(milliseconds: 300),
          pageBuilder: (_, _, _) =>
              Center(child: Setting(content: box(100, 40))),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      final state = setting(tester);
      navigator.currentState!.pop();
      await tester.pump();
      await tester.pump();
      await tester.pump(ms160);
      expect(
        [state.told, isThere()],
        [
          [true, false],
          isFalse,
        ],
      );
      await tester.pumpAndSettle();
      expect(state.told, [true, false]);
    });

    testWidgets('with its tab, of which the state stays', (tester) async {
      Widget show(int index) => page(
        IndexedStack(
          index: index,
          children: [
            Center(child: Setting(content: box(100, 40))),
            const SizedBox(),
          ],
        ),
      );
      await tester.pumpWidget(show(0));
      await open(tester);
      final state = setting(tester);
      await tester.pumpWidget(show(1));
      await tester.pumpAndSettle();
      expect(
        [isThere(), state.told],
        [
          isFalse,
          [true, false],
        ],
      );
      await tester.pumpWidget(show(0));
      await open(tester);
    });

    testWidgets('with a page of an inner Navigator that another one covers', (
      tester,
    ) async {
      final inner = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        page(
          Navigator(
            key: inner,
            onGenerateRoute: (_) => PageRouteBuilder<void>(
              pageBuilder: (_, _, _) =>
                  Center(child: Setting(content: box(100, 40))),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      final state = setting(tester);
      inner.currentState!.push(
        PageRouteBuilder<void>(
          pageBuilder: (_, _, _) =>
              const Center(child: PmButton(label: 'Next page')),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        [isThere(), state.told],
        [
          isFalse,
          [true, false],
        ],
      );
    });
  });

  testWidgets('of two that stand on each other, the one that opened last is '
      'above, also when it was on its way out', (tester) async {
    await tester.pumpWidget(
      page(
        Stack(
          children: [
            at(100, 100, Setting(name: 'One', content: box(200, 100))),
            at(100, 120, Setting(name: 'Two', content: box(200, 100))),
          ],
        ),
      ),
    );
    SettingState called(String name) => tester.state(
      find.byWidgetPredicate((one) => one is Setting && one.name == name),
    );
    bool isAbove(String name) {
      final place = tester.getRect(
        find.descendant(
          of: find.byWidget(called(name).widget),
          matching: find.byType(PanelBody),
        ),
      );
      final body = tester.renderObject(
        find.descendant(
          of: find.byWidget(called(name).widget),
          matching: find.byType(PanelBody),
        ),
      );
      return tester
          .hitTestOnBinding(place.center)
          .path
          .any((entry) => entry.target == body);
    }

    called('One').set(open: true);
    await tester.pumpAndSettle();
    called('One').set(open: false);
    called('Two').set(open: true);
    await tester.pump();
    await tester.pump(ms40);
    called('One').set(open: true);
    await tester.pump();
    await tester.pumpAndSettle();
    expect([isAbove('One'), isAbove('Two')], [true, false]);
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect(isAbove('Two'), isTrue);
    expect(called('One').open, isFalse);
  });

  group('the application', () {
    testWidgets('may keep it open', (tester) async {
      await tester.pumpWidget(
        page(const Center(child: Setting(open: true, takes: false))),
      );
      await tester.pumpAndSettle();
      await pressEscape(tester);
      await tester.pumpAndSettle();
      await pressEscape(tester);
      await tester.tapAt(const Offset(5, 5));
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
      expect(setting(tester).told, [false, false, false]);
    });

    testWidgets('hears two presses without a frame between them as two', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(Center(child: Setting(content: box(100, 40)))),
      );
      await tester.tap(trigger);
      await tester.tap(trigger);
      expect(setting(tester).told, [true, false]);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
      await open(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      expect(setting(tester).told, [true, false, true, false]);
    });

    testWidgets('gets the press on the Button too', (tester) async {
      final told = <String>[];
      await tester.pumpWidget(
        page(
          Center(
            child: PmPopover(
              onOpenChange: (_) => told.add('open'),
              trigger: Beside('Settings', told),
              label: 'Settings panel',
              content: box(100, 40),
            ),
          ),
        ),
      );
      await tester.tap(trigger);
      expect(told, ['Settings', 'open']);
    });

    testWidgets('gets it while the panel is open as well, and the Button '
        'looks pressed', (tester) async {
      final told = <String>[];
      await tester.pumpWidget(
        page(
          Center(
            child: PmPopover(
              open: true,
              onOpenChange: (open) => told.add('$open'),
              trigger: Beside('Settings', told),
              label: 'Settings panel',
              content: box(100, 40),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final finger = await tester.startGesture(tester.getCenter(trigger));
      await tester.pumpAndSettle();
      expect(fillOf(trigger), light.primaryPressed);
      expect(told, isEmpty);
      await finger.up();
      expect(told, ['Settings', 'false']);
    });

    testWidgets('is told when it has no Overlay, and shows the trigger', (
      tester,
    ) async {
      final reports = await reportsOf(() async {
        await tester.pumpWidget(app(const Setting(open: true)));
        await tester.pumpAndSettle();
      });
      expect(reports, [contains('there is no Overlay above it')]);
      expect(trigger, findsOneWidget);
      expect(panelStack.panels, isEmpty);
    });
  });

  group('the theme', () {
    testWidgets('changes its colours at once while it is open', (tester) async {
      const violet = Color(0xFF7C4DFF);
      Widget show(PmMode mode, [PmPrimary? primary]) => page(
        const Center(
          child: Setting(content: PmButton(label: 'Inside')),
        ),
        mode: mode,
        primary: primary,
      );
      await tester.pumpWidget(show(PmMode.light));
      await open(tester);
      Color fill() => drawnBy(find.byType(Placed))[1].color;
      expect(fill(), light.background);
      await tester.pumpWidget(show(PmMode.dark));
      expect(fill(), PmColors.dark.background);
      await tester.pumpWidget(show(PmMode.light, const PmPrimary(violet)));
      expect(fill(), light.background);
      expect(fillOf(button('Inside')), violet);
      await tester.pumpAndSettle();
      expect(
        [isThere(), setting(tester).told],
        [
          isTrue,
          [true],
        ],
      );
    });

    testWidgets('is that of the place where it stands', (tester) async {
      await tester.pumpWidget(
        page(
          PmTheme(
            mode: PmMode.dark,
            child: Center(
              child: MediaQuery(
                data: const MediaQueryData(
                  size: Size(800, 600),
                  textScaler: TextScaler.linear(2),
                ),
                child: Setting(
                  content: Builder(
                    builder: (context) => Text(
                      '${PmTheme.of(context).mode.name} '
                      '${MediaQuery.textScalerOf(context).scale(10)}',
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await open(tester);
      expect(drawnBy(find.byType(Placed))[1].color, PmColors.dark.background);
      expect(find.text('dark 20.0'), findsOneWidget);
    });

    testWidgets('may stand below the Navigator: a small control still has its '
        'press area', (tester) async {
      final pressed = <String>[];
      await tester.pumpWidget(
        WidgetsApp(
          color: light.background,
          onGenerateRoute: (_) => PageRouteBuilder<void>(
            pageBuilder: (_, _, _) => PmTheme(
              child: Center(
                child: Setting(
                  content: Beside('Small', pressed, size: PmButtonSize.sm),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester);
      final small = tester.getRect(button('Small'));
      expect(small.height, lessThan(48));
      await tester.tapAt(small.bottomCenter + const Offset(0, 3));
      expect(pressed, ['Small']);
    });
  });

  group('a screen reader', () {
    testWidgets('gets a dialog with its name, and what stands in it', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(page(const Center(child: Setting())));
      expect(
        announcedAs(tester, 'Settings').flagsCollection.isExpanded,
        Tristate.isFalse,
      );
      await open(tester);
      expect(
        announcedAs(tester, 'Settings').flagsCollection.isExpanded,
        Tristate.isTrue,
      );
      final dialog = announcedAs(tester, 'Settings panel');
      expect(dialog.role, SemanticsRole.dialog);
      expect(dialog.flagsCollection.scopesRoute, isTrue);
      expect(dialog.flagsCollection.namesRoute, isTrue);
      expect(allAnnouncedAs(tester, 'Reset'), hasLength(1));
      expect(
        announcedAs(tester, 'Reset').flagsCollection.isExpanded,
        Tristate.none,
        reason: 'it is nobody\'s trigger',
      );
      semantics.dispose();
    });

    testWidgets('does not get the words of a Field around the trigger inside', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final pressed = <String>[];
      Widget show({required bool disabled}) => page(
        Center(
          child: FieldScope(
            description: 'Of the trigger',
            required: true,
            disabled: disabled,
            child: Setting(open: true, content: Beside('Inside', pressed)),
          ),
        ),
      );
      await tester.pumpWidget(show(disabled: false));
      await tester.pumpAndSettle();
      expect(announcedAs(tester, 'Settings').hint, 'Of the trigger');
      final inside = announcedAs(tester, 'Inside');
      expect(inside.hint, isEmpty);
      expect(inside.flagsCollection.isRequired, Tristate.none);
      await tester.pumpWidget(show(disabled: true));
      await tester.pumpAndSettle();
      await tester.tap(button('Inside'));
      expect(pressed, ['Inside']);
      semantics.dispose();
    });
  });
}
