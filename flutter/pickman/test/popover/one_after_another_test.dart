// The application closes one Popover and opens another in the same frame: the focus goes with it.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel_stack.dart';

import '../shared/stage.dart' show ms16, tab;
import 'application.dart';

void main() {
  SettingState called(WidgetTester tester, String name) => tester.state(
    find.byWidgetPredicate((one) => one is Setting && one.name == name),
  );

  Widget inside(String name) => PmButton(label: 'in $name');

  Setting named(String name, {Widget? content}) =>
      Setting(name: name, content: content ?? inside(name));

  /// One below the other, each with a Button behind it.
  Widget list(List<Widget> popovers) => page(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (index, popover) in popovers.indexed) ...[
          popover,
          PmButton(label: 'after ${index + 1}'),
        ],
      ],
    ),
  );

  late List<Widget> Function() popovers;

  Future<void> show(WidgetTester tester, List<Widget> Function() all) {
    popovers = all;
    return tester.pumpWidget(list(all()));
  }

  /// Changes them between two frames, and draws the first one. As in an application that holds in one place
  /// which of them is open, they are built in the order of the page.
  Future<void> set(WidgetTester tester, Map<String, bool> open) async {
    for (final MapEntry(key: name, value: open) in open.entries) {
      called(tester, name).set(open: open);
    }
    await tester.pumpWidget(list(popovers()));
  }

  /// Sees that the focus is on [label] in this frame and stays there until everything is at rest.
  Future<void> expectStays(WidgetTester tester, String? label) async {
    for (var frame = 0; frame < 20; frame++) {
      expect(focusedNow(), label, reason: 'frame $frame');
      await tester.pump(ms16);
    }
    await tester.pumpAndSettle();
    expect(focusedNow(), label, reason: 'at rest');
  }

  for (final (from, to) in [('A', 'B'), ('B', 'A')]) {
    testWidgets('from $from to $to: it is in $to', (tester) async {
      await show(tester, () => [named('A'), named('B')]);
      await set(tester, {from: true});
      await expectStays(tester, 'in $from');
      await set(tester, {from: false, to: true});
      await expectStays(tester, 'in $to');
      expect(called(tester, from).told, isEmpty);
      expect(called(tester, to).told, isEmpty);
      // It belongs to that one now, and goes back to its trigger.
      await set(tester, {to: false});
      await expectStays(tester, to);
    });

    for (final before in [0, 16, 60]) {
      testWidgets('from $from to $to, $before ms after $from began to open', (
        tester,
      ) async {
        await show(tester, () => [named('A'), named('B')]);
        await set(tester, {from: true});
        await tester.pump(Duration(milliseconds: before));
        await set(tester, {from: false, to: true});
        await expectStays(tester, 'in $to');
      });

      testWidgets('$to turns round while $from leaves, $before ms after the '
          'change before', (tester) async {
        await show(tester, () => [named('A'), named('B')]);
        await set(tester, {to: true});
        await tester.pumpAndSettle();
        await set(tester, {to: false, from: true});
        await tester.pump(Duration(milliseconds: before));
        await set(tester, {to: true, from: false});
        await expectStays(tester, 'in $to');
      });
    }

    testWidgets('from $from to $to, which has no control', (tester) async {
      await show(
        tester,
        () => [
          for (final name in ['A', 'B'])
            named(name, content: name == to ? box(100, 40) : null),
        ],
      );
      await set(tester, {from: true});
      await tester.pumpAndSettle();
      await set(tester, {from: false, to: true});
      // The panel itself has it.
      await expectStays(tester, '$to panel');
    });

    final ways = <String, Future<void> Function(WidgetTester tester)>{
      'Escape': (tester) => tester.sendKeyEvent(LogicalKeyboardKey.escape),
      'a press outside': (tester) => tester.tapAt(const Offset(700, 500)),
      'Tab': (tester) => tester.sendKeyEvent(LogicalKeyboardKey.tab),
      'Shift and Tab': (tester) async {
        await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      },
      'Back': (tester) => tester.binding.handlePopRoute(),
    };
    for (final MapEntry(key: name, value: close) in ways.entries) {
      testWidgets('$name closes $from in the frame in which $to opens', (
        tester,
      ) async {
        await show(tester, () => [named('A'), named('B')]);
        await set(tester, {from: true});
        await tester.pumpAndSettle();
        await close(tester);
        expect(called(tester, from).told, [false]);
        await set(tester, {to: true});
        await expectStays(tester, 'in $to');
      });
    }

    for (final becomes in ['gone', 'disabled']) {
      testWidgets('from $from to $to while the trigger of $from is $becomes', (
        tester,
      ) async {
        List<Widget> both({required bool isThere}) => [
          for (final name in ['A', 'B'])
            Setting(
              name: name,
              content: inside(name),
              hasTrigger: isThere || name != from || becomes != 'gone',
              isDisabled: !isThere && name == from && becomes == 'disabled',
            ),
        ];
        await show(tester, () => both(isThere: true));
        await set(tester, {from: true});
        await tester.pumpAndSettle();
        called(tester, from).set(open: false);
        called(tester, to).set(open: true);
        await show(tester, () => both(isThere: false));
        await expectStays(tester, 'in $to');
      });
    }
  }

  for (final name in ['A', 'B']) {
    testWidgets('$name opens in the frame in which the user presses another '
        'control', (tester) async {
      await show(tester, () => [named('A'), named('B')]);
      for (final other in ['after 1', 'after 2']) {
        await tester.tap(button(other));
        await set(tester, {name: true});
        await expectStays(tester, 'in $name');
        await set(tester, {name: false});
        await tester.pumpAndSettle();
      }
    });
  }

  testWidgets('three pass it on in three frames, there and back', (
    tester,
  ) async {
    await show(tester, () => [named('A'), named('B'), named('C')]);
    await set(tester, {'A': true});
    expect(focusedNow(), 'in A');
    var last = 'A';
    for (final next in ['B', 'C', 'B', 'A', 'C', 'A']) {
      await set(tester, {last: false, next: true});
      expect(focusedNow(), 'in $next');
      last = next;
    }
    await expectStays(tester, 'in A');
    expect(panelStack.panels, hasLength(1));
  });

  for (final isBefore in [true, false]) {
    for (final closesBoth in [false, true]) {
      testWidgets('an inner one closes ${closesBoth ? 'with' : 'without'} its '
          'outer one, and another one opens '
          '${isBefore ? 'before' : 'behind'} that', (tester) async {
        await show(
          tester,
          () => [
            if (isBefore) named('X'),
            named('Outer', content: named('Inner')),
            if (!isBefore) named('X'),
          ],
        );
        await set(tester, {'Outer': true});
        await set(tester, {'Inner': true});
        await tester.pumpAndSettle();
        expect(focusedNow(), 'in Inner');
        await set(tester, {
          if (closesBoth) 'Outer': false,
          if (!closesBoth) 'Inner': false,
          'X': true,
        });
        await expectStays(tester, 'in X');
      });
    }
  }

  testWidgets('one that closes alone gives it back to its trigger, and one '
      'that Tab leaves does not take it', (tester) async {
    await show(tester, () => [named('A'), named('B')]);
    for (final (name, after) in [('A', 'after 1'), ('B', 'after 2')]) {
      await set(tester, {name: true});
      await tester.pumpAndSettle();
      await set(tester, {name: false});
      await expectStays(tester, name);
      await set(tester, {name: true});
      await tester.pumpAndSettle();
      await tab(tester);
      await expectStays(tester, after);
    }
  });

  testWidgets('one that is there from the start does not take it from the '
      'trigger of the one that closes', (tester) async {
    List<Widget> all({required bool hasNew}) => [
      if (hasNew) const Setting(key: ValueKey('new'), name: 'New', open: true),
      const Setting(key: ValueKey('A'), name: 'A'),
    ];
    await show(tester, () => all(hasNew: false));
    await set(tester, {'A': true});
    await tester.pumpAndSettle();
    called(tester, 'A').set(open: false);
    await show(tester, () => all(hasNew: true));
    await expectStays(tester, 'A');
  });
}
