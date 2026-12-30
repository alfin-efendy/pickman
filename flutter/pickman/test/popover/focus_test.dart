// Where the focus goes when it does not go the plain way: to a control that has to be scrolled to, and past
// a trigger that takes none.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import '../shared/stage.dart';
import 'application.dart';

void main() {
  Rect panel(WidgetTester tester) => tester.getRect(find.byType(PanelBody));

  testWidgets('the control that has it first is scrolled into view, and the '
      'page stays', (tester) async {
    final semantics = tester.ensureSemantics();
    final scroll = ScrollController(initialScrollOffset: 100);
    addTearDown(scroll.dispose);
    await tester.pumpWidget(
      page(
        SingleChildScrollView(
          controller: scroll,
          child: SizedBox(
            height: 2000,
            child: at(
              100,
              350,
              Setting(
                content: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    box(200, 580),
                    const PmButton(label: 'Go'),
                    box(200, 300),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(focusedLabel(tester), 'Go');
    final go = tester.getRect(button('Go'));
    expect(go.top, greaterThanOrEqualTo(panel(tester).top));
    expect(go.bottom, lessThanOrEqualTo(panel(tester).bottom));
    expect(scroll.offset, 100);
    semantics.dispose();
  });

  testWidgets('one that is in view already does not move the content', (
    tester,
  ) async {
    await tester.pumpWidget(
      page(
        at(
          100,
          250,
          Setting(
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const PmButton(label: 'Go'),
                box(200, 900),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.tap(button('Settings'));
    await tester.pumpAndSettle();
    expect(tester.getRect(button('Go')).top, panel(tester).top + 16);
  });

  testWidgets('one that was scrolled away comes back into view when the panel '
      'turns round', (tester) async {
    await tester.pumpWidget(
      page(
        at(
          100,
          250,
          Setting(
            open: true,
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const PmButton(label: 'Go'),
                box(200, 900),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final go = button('Go');
    await tester.dragFrom(panel(tester).center, const Offset(0, -400));
    await tester.pumpAndSettle();
    expect(tester.getRect(go).bottom, lessThan(panel(tester).top));
    final setting = tester.state<SettingState>(find.byType(Setting));
    setting.set(open: false);
    await tester.pump();
    await tester.pump(ms16);
    setting.set(open: true);
    await tester.pumpAndSettle();
    expect(tester.getRect(go).top, greaterThanOrEqualTo(panel(tester).top));
  });

  group('past a trigger that takes no focus', () {
    /// An open panel with one control, whose trigger is no control that can have the focus then.
    Future<void> openOver(WidgetTester tester, Widget Function() end) async {
      final isOn = ValueNotifier(true);
      addTearDown(isOn.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              const PmButton(label: 'Before'),
              const PmButton(label: 'Just before'),
              PmPopover(
                trigger: ValueListenableBuilder(
                  valueListenable: isOn,
                  builder: (_, isOn, _) =>
                      isOn ? const PmButton(label: 'Settings') : end(),
                ),
                label: 'Settings panel',
                content: const PmButton(label: 'Inside'),
              ),
              const SizedBox(height: 200),
              const PmButton(label: 'After'),
              const PmButton(label: 'Last'),
            ],
          ),
        ),
      );
      await tester.tap(button('Settings'));
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inside');
      isOn.value = false;
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inside');
    }

    Widget disabled() => const PmButton(label: 'Settings', disabled: true);

    testWidgets('Tab goes on to what follows it', (tester) async {
      final semantics = tester.ensureSemantics();
      await openOver(tester, disabled);
      await tab(tester);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'After');
      expect(find.byType(PanelBody), findsNothing);
      semantics.dispose();
    });

    testWidgets('Shift+Tab goes back to what stands before it', (tester) async {
      final semantics = tester.ensureSemantics();
      await openOver(tester, disabled);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Just before');
      expect(find.byType(PanelBody), findsNothing);
      semantics.dispose();
    });
  });

  group('Escape leaves the focus nowhere', () {
    /// Tab has been on Before, and then on the trigger, which opened its panel.
    Future<void> openByKey(WidgetTester tester, Widget Function() end) async {
      final isOn = ValueNotifier(true);
      addTearDown(isOn.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              const PmButton(label: 'Before'),
              PmPopover(
                trigger: ValueListenableBuilder(
                  valueListenable: isOn,
                  builder: (_, isOn, _) =>
                      isOn ? const PmButton(label: 'Settings') : end(),
                ),
                label: 'Settings panel',
                content: const PmButton(label: 'Inside'),
              ),
              const SizedBox(height: 200),
              const PmButton(label: 'After'),
            ],
          ),
        ),
      );
      await tab(tester);
      await tab(tester);
      expect(focusedLabel(tester), 'Settings');
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inside');
      isOn.value = false;
      await tester.pumpAndSettle();
    }

    testWidgets('when the trigger became disabled', (tester) async {
      final semantics = tester.ensureSemantics();
      await openByKey(
        tester,
        () => const PmButton(label: 'Settings', disabled: true),
      );
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(find.byType(PanelBody), findsNothing);
      expect(focusedLabel(tester), isNull);
      semantics.dispose();
    });

    testWidgets('and so does a trigger that goes', (tester) async {
      final semantics = tester.ensureSemantics();
      await openByKey(tester, () => const SizedBox());
      expect(find.byType(PanelBody), findsNothing);
      expect(focusedLabel(tester), isNull);
      semantics.dispose();
    });
  });

  group('a panel that has the focus itself', () {
    late ScrollController pageScroll;

    Future<ScrollPosition> openOne(
      WidgetTester tester, {
      required bool reduced,
    }) async {
      pageScroll = ScrollController(initialScrollOffset: 100);
      addTearDown(pageScroll.dispose);
      await tester.pumpWidget(
        page(
          SingleChildScrollView(
            controller: pageScroll,
            child: SizedBox(
              height: 3000,
              child: at(100, 250, Setting(open: true, content: box(100, 2000))),
            ),
          ),
          reduced: reduced,
        ),
      );
      await tester.pumpAndSettle();
      return tester
          .state<ScrollableState>(
            find.descendant(
              of: find.byType(PanelBody),
              matching: find.byType(Scrollable),
            ),
          )
          .position;
    }

    for (final reduced in [false, true]) {
      testWidgets('scrolls with the keys, and the page stays'
          '${reduced ? ', at once under reduced motion' : ''}', (tester) async {
        final inside = await openOne(tester, reduced: reduced);
        Future<double> by(LogicalKeyboardKey key) async {
          final before = inside.pixels;
          await tester.sendKeyEvent(key);
          if (reduced) {
            await tester.pump();
            expect(tester.hasRunningAnimations, isFalse);
          }
          await tester.pumpAndSettle();
          return inside.pixels - before;
        }

        expect(await by(LogicalKeyboardKey.arrowDown), greaterThan(0));
        expect(await by(LogicalKeyboardKey.arrowUp), lessThan(0));
        expect(inside.pixels, 0);
        final paged = await by(LogicalKeyboardKey.pageDown);
        expect(paged, closeTo(inside.viewportDimension * 0.8, 0.01));
        expect(await by(LogicalKeyboardKey.pageUp), closeTo(-paged, 0.01));
        await by(LogicalKeyboardKey.end);
        expect(inside.pixels, inside.maxScrollExtent);
        await by(LogicalKeyboardKey.arrowDown);
        expect(inside.pixels, inside.maxScrollExtent);
        await by(LogicalKeyboardKey.home);
        expect(inside.pixels, 0);
        expect(pageScroll.offset, 100);
      });
    }
  });

  group('with the focus on a control in a long panel', () {
    for (final reduced in [false, true]) {
      testWidgets('keys the control leaves alone scroll the panel'
          '${reduced ? ' at once under reduced motion' : ''}', (tester) async {
        final focus = FocusNode();
        addTearDown(focus.dispose);
        final pageScroll = ScrollController(initialScrollOffset: 100);
        addTearDown(pageScroll.dispose);
        final content = Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmButton(label: 'Go', focusNode: focus),
            box(100, 2000),
          ],
        );
        await tester.pumpWidget(
          page(
            SingleChildScrollView(
              controller: pageScroll,
              child: SizedBox(
                height: 3000,
                child: at(100, 250, Setting(open: true, content: content)),
              ),
            ),
            reduced: reduced,
          ),
        );
        await tester.pumpAndSettle();
        final inside = Scrollable.of(tester.element(button('Go'))).position;
        Future<double> by(LogicalKeyboardKey key) async {
          expect(focus.hasPrimaryFocus, isTrue);
          final before = inside.pixels;
          await tester.sendKeyEvent(key);
          if (reduced) {
            await tester.pump();
            expect(tester.hasRunningAnimations, isFalse);
          }
          await tester.pumpAndSettle();
          return inside.pixels - before;
        }

        await by(LogicalKeyboardKey.end);
        expect(inside.pixels, inside.maxScrollExtent);
        await by(LogicalKeyboardKey.home);
        expect(inside.pixels, 0);
        expect(await by(LogicalKeyboardKey.arrowDown), greaterThan(0));
        expect(await by(LogicalKeyboardKey.arrowUp), lessThan(0));
        final paged = await by(LogicalKeyboardKey.pageDown);
        expect(paged, closeTo(inside.viewportDimension * 0.8, 0.01));
        expect(await by(LogicalKeyboardKey.pageUp), closeTo(-paged, 0.01));
        expect(pageScroll.offset, 100);
      });
    }

    testWidgets('a key the control takes does not scroll the panel', (
      tester,
    ) async {
      var taken = 0;
      final content = Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Focus(
            onKeyEvent: (_, event) {
              if (event is KeyDownEvent &&
                  event.logicalKey == LogicalKeyboardKey.end) {
                taken++;
                return KeyEventResult.handled;
              }
              return KeyEventResult.ignored;
            },
            child: box(100, 40),
          ),
          box(100, 2000),
        ],
      );
      await tester.pumpWidget(
        page(Center(child: Setting(open: true, content: content))),
      );
      await tester.pumpAndSettle();
      final inside = Scrollable.of(tester.element(find.byWidget(content)))
          .position;
      await tester.sendKeyEvent(LogicalKeyboardKey.end);
      await tester.pumpAndSettle();
      expect(taken, 1);
      expect(inside.pixels, 0);
    });
  });

  testWidgets('the place of a trigger is no stop for Tab', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      page(
        const Column(
          children: [
            PmButton(label: 'Before'),
            Setting(),
            PmButton(label: 'After'),
          ],
        ),
      ),
    );
    for (final label in ['Before', 'Settings', 'After', 'Before']) {
      await tab(tester);
      expect(focusedLabel(tester), label);
    }
    semantics.dispose();
  });
}
