// Who gets a press, a finger and the action of a screen reader while panels open, stand and leave.

import 'dart:ui' show SemanticsAction;

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';

import '../shared/stage.dart';
import 'application.dart';

const light = PmColors.light;
const ms40 = Duration(milliseconds: 40);

void main() {
  late List<String> told;
  setUp(() => told = []);

  final trigger = button('Settings');
  int panels() => find.byType(PanelBody).evaluate().length;

  SettingState called(WidgetTester tester, String name) => tester.state(
    find.byWidgetPredicate((one) => one is Setting && one.name == name),
  );

  /// An open Popover at the top, and [below] far under it.
  Widget over(Widget below, {Widget? content, Key? key}) => page(
    Column(
      children: [
        Setting(key: key, open: true, content: content ?? box(100, 40)),
        const SizedBox(height: 200),
        below,
      ],
    ),
  );

  Future<void> show(WidgetTester tester, Widget application) async {
    await tester.pumpWidget(application);
    await tester.pumpAndSettle();
  }

  group('what went down in a panel that leaves', () {
    testWidgets('presses nothing there any more', (tester) async {
      await show(tester, over(box(1, 1), content: Beside('Save', told)));
      final finger = await tester.startGesture(
        tester.getCenter(button('Save')),
      );
      await tester.pumpAndSettle();
      expect(fillOf(button('Save')), light.primaryPressed);
      await pressEscape(tester);
      await tester.pump(ms40);
      expect(panels(), 1);
      await finger.up();
      await tester.pumpAndSettle();
      expect(told, isEmpty);
    });

    testWidgets('nor does it with a detector of the application', (
      tester,
    ) async {
      final field = GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => told.add('tap'),
        onLongPress: () => told.add('long press'),
        onTapCancel: () => told.add('cancel'),
        child: box(100, 40),
      );
      await show(tester, over(box(1, 1), content: field));
      final finger = await tester.startGesture(
        tester.getCenter(find.byWidget(field)),
      );
      await tester.pump(ms160);
      await pressEscape(tester);
      await tester.pump(ms40);
      expect(told, ['cancel']);
      await finger.up();
      await tester.pumpAndSettle();
      expect(told, ['cancel']);
    });

    testWidgets('neither when that turns round before it lifts', (
      tester,
    ) async {
      await show(tester, over(box(1, 1), content: Beside('Save', told)));
      final finger = await tester.startGesture(
        tester.getCenter(button('Save')),
      );
      await pressEscape(tester);
      await tester.pump(ms40);
      called(tester, 'Settings').set(open: true);
      await tester.pumpAndSettle();
      await finger.up();
      await tester.pumpAndSettle();
      expect(told, isEmpty);
      await tester.tap(button('Save'));
      expect(told, ['Save']);
    });

    testWidgets('a press on its trigger does not open it again either', (
      tester,
    ) async {
      await show(tester, over(box(1, 1)));
      final finger = await tester.startGesture(tester.getCenter(trigger));
      await tester.tapAt(const Offset(5, 500));
      await tester.pump();
      await tester.pump(ms40);
      await finger.up();
      await tester.pumpAndSettle();
      expect(called(tester, 'Settings').told, [false]);
    });

    testWidgets('a press that closes it is done to its end', (tester) async {
      final key = GlobalKey<SettingState>();
      await show(
        tester,
        over(
          box(1, 1),
          key: key,
          content: PmButton(
            label: 'Save',
            onPress: () {
              told.add('Save');
              key.currentState!.set(open: false);
            },
          ),
        ),
      );
      await tester.tap(button('Save'));
      await tester.pumpAndSettle();
      expect(told, ['Save']);
      expect(panels(), 0);
    });
  });

  group('a panel in a panel that leaves', () {
    late GlobalKey<SettingState> outer;

    Future<void> showBoth(WidgetTester tester) async {
      outer = GlobalKey();
      await show(
        tester,
        page(
          at(
            100,
            50,
            Setting(
              key: outer,
              name: 'Outer',
              content: Setting(
                open: true,
                name: 'Inner',
                content: Beside('Deep', told),
              ),
            ),
          ),
        ),
      );
      await letOpen(tester, 'Outer');
      expect(panels(), 2);
    }

    testWidgets('leaves with it: no press, no name and no Back', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await showBoth(tester);
      final deep = tester.getCenter(button('Deep'));
      outer.currentState!.set(open: false);
      await tester.pump();
      expect(panelStack.panels, isEmpty);
      expect(allAnnouncedAs(tester, 'Deep'), isEmpty);
      await tester.pump(ms40);
      expect(panels(), 2);
      await tester.tapAt(deep);
      expect(told, isEmpty);
      await tester.pumpAndSettle();
      expect(panels(), 0);
      expect(focusedLabel(tester), 'Outer');
      semantics.dispose();
    });

    testWidgets('tells once that it closed', (tester) async {
      await showBoth(tester);
      final inner = called(tester, 'Inner');
      outer.currentState!.set(open: false);
      await tester.pumpAndSettle();
      expect(inner.told, [false]);
    });

    testWidgets('a finger in it is let go', (tester) async {
      await showBoth(tester);
      final finger = await tester.startGesture(
        tester.getCenter(button('Deep')),
      );
      outer.currentState!.set(open: false);
      await tester.pump();
      await tester.pump(ms40);
      await finger.up();
      await tester.pumpAndSettle();
      expect(told, isEmpty);
    });
  });

  group('a press outside', () {
    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      testWidgets('on the trigger of the outer of two panels closes the inner '
          'one alone: ${kind.name}', (tester) async {
        await show(
          tester,
          page(
            at(
              100,
              50,
              Setting(
                open: true,
                name: 'Outer',
                content: Setting(
                  open: true,
                  name: 'Inner',
                  content: box(50, 50),
                ),
              ),
            ),
          ),
        );
        final (outer, inner) = (
          called(tester, 'Outer'),
          called(tester, 'Inner'),
        );
        await tester.tap(button('Outer'), kind: kind, warnIfMissed: false);
        await tester.pumpAndSettle();
        expect(
          [outer.told, inner.told, panels()],
          [
            isEmpty,
            [false],
            1,
          ],
        );
        await tester.tap(button('Outer'), kind: kind);
        await tester.pumpAndSettle();
        expect(
          [outer.told, panels()],
          [
            [false],
            0,
          ],
        );
      });
    }

    testWidgets('counts for each finger by itself', (tester) async {
      await show(tester, over(Beside('Other', told)));
      final first = await tester.startGesture(const Offset(5, 5));
      await tester.tap(button('Other'), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(told, isEmpty);
      expect(panels(), 0);
      await first.up();
      await tester.pumpAndSettle();
      expect(called(tester, 'Settings').told, [false]);
    });

    testWidgets('of a second finger is no long press on the page', (
      tester,
    ) async {
      const field = ValueKey('field');
      await show(
        tester,
        over(
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onLongPress: () => told.add('long press'),
            child: const SizedBox(key: field, width: 100, height: 60),
          ),
        ),
      );
      final first = await tester.startGesture(const Offset(5, 5));
      await tester.pump(const Duration(milliseconds: 550));
      await tester.longPress(find.byKey(field), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(told, isEmpty);
      expect(panels(), 0);
      await first.cancel();
      await tester.pumpAndSettle();
      expect(called(tester, 'Settings').told, [false]);
    });

    testWidgets('does not close a panel under one that opened since', (
      tester,
    ) async {
      final second = GlobalKey<SettingState>();
      await show(
        tester,
        over(Setting(key: second, name: 'Second', content: box(100, 40))),
      );
      final finger = await tester.startGesture(const Offset(5, 5));
      second.currentState!.set(open: true);
      await tester.pumpAndSettle();
      expect(panelStack.panels, hasLength(2));
      await finger.up();
      await tester.pumpAndSettle();
      expect(called(tester, 'Settings').told, isEmpty);
      expect(second.currentState!.told, isEmpty);
    });

    testWidgets('is over with the panel that it was meant for', (tester) async {
      await show(tester, over(Beside('Other', told)));
      final setting = called(tester, 'Settings');
      final finger = await tester.startGesture(
        tester.getCenter(button('Other')),
      );
      await pressEscape(tester);
      await tester.pumpAndSettle();
      setting.set(open: true);
      await tester.pumpAndSettle();
      await finger.up();
      await tester.pumpAndSettle();
      expect(setting.told, [false]);
      expect(told, isEmpty);
      expect(panels(), 1);
    });
  });

  group('beside a small trigger, in its press area,', () {
    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      testWidgets('a press is one on the trigger: ${kind.name}', (
        tester,
      ) async {
        Widget one({required bool open}) => page(
          Center(
            child: PmPopover(
              open: open,
              label: 'Settings panel',
              onOpenChange: (open) => told.add('open $open'),
              trigger: Beside('Small', told, size: PmButtonSize.sm),
              content: box(100, 40),
            ),
          ),
        );
        await show(tester, one(open: false));
        final small = button('Small');
        final beside = tester.getRect(small).bottomCenter + const Offset(0, 3);
        await tester.tapAt(beside, kind: kind);
        expect(told, ['Small', 'open true']);
        told.clear();
        await show(tester, one(open: true));
        final pointer = await tester.startGesture(beside, kind: kind);
        await tester.pumpAndSettle();
        expect(told, isEmpty);
        expect(fillOf(small), light.primaryPressed);
        await pointer.up();
        await tester.pump();
        expect(told, ['Small', 'open false']);
      });
    }

    testWidgets('also with another open panel below', (tester) async {
      await show(
        tester,
        page(
          Column(
            children: [
              Setting(open: true, name: 'First', content: box(100, 40)),
              const SizedBox(height: 200),
              PmPopover(
                label: 'Second panel',
                open: true,
                trigger: Beside('Small', told, size: PmButtonSize.sm),
                content: box(100, 40),
              ),
            ],
          ),
        ),
      );
      expect(panelStack.panels, hasLength(2));
      final beside =
          tester.getRect(button('Small')).bottomCenter + const Offset(0, 3);
      await tester.tapAt(beside);
      expect(told, ['Small']);
      expect(called(tester, 'First').told, isEmpty);
    });

    testWidgets('one of a panel in a panel too', (tester) async {
      await show(
        tester,
        page(
          at(
            100,
            50,
            Setting(
              open: true,
              name: 'Outer',
              content: PmPopover(
                label: 'Inner panel',
                trigger: Beside('Small', told, size: PmButtonSize.sm),
                content: box(100, 40),
              ),
            ),
          ),
        ),
      );
      final beside =
          tester.getRect(button('Small')).bottomCenter + const Offset(0, 3);
      for (final open in [2, 1, 2, 1]) {
        await tester.tapAt(beside);
        await tester.pumpAndSettle();
        expect(panels(), open);
      }
      expect(told, hasLength(4));
      expect(called(tester, 'Outer').told, isEmpty);
    });
  });

  group('a screen reader that presses', () {
    Future<void> press(WidgetTester tester, String label) async {
      final node = allAnnounced(tester)
          .singleWhere((node) => node.getSemanticsData().label == label);
      expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
      tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
        node.id,
        SemanticsAction.tap,
      );
      await tester.pumpAndSettle();
    }

    testWidgets('a Button outside closes the panel, and that alone', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await show(tester, over(Beside('Outside', told)));
      final setting = called(tester, 'Settings');
      await press(tester, 'Outside');
      expect(told, isEmpty);
      expect(setting.told, [false]);
      expect(panels(), 0);
      await press(tester, 'Outside');
      expect(told, ['Outside']);
      semantics.dispose();
    });

    testWidgets('the trigger gives that its press too', (tester) async {
      final semantics = tester.ensureSemantics();
      await show(
        tester,
        page(
          Center(
            child: PmPopover(
              label: 'Settings panel',
              trigger: Beside('Settings', told),
              content: box(100, 40),
            ),
          ),
        ),
      );
      for (final open in [1, 0]) {
        await press(tester, 'Settings');
        expect(panels(), open);
      }
      expect(told, ['Settings', 'Settings']);
      semantics.dispose();
    });

    testWidgets('a control in it or its trigger does what a finger does', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await show(tester, over(box(1, 1), content: Beside('Inside', told)));
      final setting = called(tester, 'Settings');
      await press(tester, 'Inside');
      expect(told, ['Inside']);
      expect(setting.told, isEmpty);
      await press(tester, 'Settings');
      expect(setting.told, [false]);
      expect(panels(), 0);
      await press(tester, 'Settings');
      expect(setting.told, [false, true]);
      expect(panels(), 1);
      semantics.dispose();
    });

    testWidgets('a Button in the outer of two panels closes the inner one', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await show(
        tester,
        page(
          at(
            100,
            50,
            Setting(
              open: true,
              name: 'Outer',
              content: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Beside('In the outer', told),
                  Setting(open: true, name: 'Inner', content: box(50, 50)),
                ],
              ),
            ),
          ),
        ),
      );
      expect(panels(), 2);
      await press(tester, 'In the outer');
      expect(told, isEmpty);
      expect(panels(), 1);
      await press(tester, 'In the outer');
      expect(told, ['In the outer']);
      expect(panels(), 1);
      await press(tester, 'Outer');
      expect(panels(), 0);
      semantics.dispose();
    });
  });
}
