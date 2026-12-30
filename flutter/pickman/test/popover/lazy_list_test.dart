// A Popover in a list that builds only the rows that are near its window.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';

import 'application.dart';

void main() {
  final setting = find.byType(Setting, skipOffstage: false);
  Rect panel(WidgetTester tester) =>
      tester.getRect(find.byType(PanelBody, skipOffstage: false));

  /// A list of rows, each 100 long, with an open Popover in the third one.
  Future<ScrollController> show(
    WidgetTester tester, {
    double height = 40,
    Axis axis = Axis.vertical,
    bool reverse = false,
  }) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await tester.pumpWidget(
      page(
        ListView.builder(
          controller: scroll,
          scrollDirection: axis,
          reverse: reverse,
          itemCount: 100,
          itemExtent: 100,
          itemBuilder: (_, row) => row == 2
              ? Center(child: Setting(open: true, content: box(100, height)))
              : const SizedBox(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(panel(tester).size, Size(132, height + 32));
    return scroll;
  }

  testWidgets('stays open when its row is scrolled away, and is back with it', (
    tester,
  ) async {
    final scroll = await show(tester);
    final place = panel(tester);
    final state = tester.state<SettingState>(setting);
    scroll.jumpTo(3000);
    await tester.pumpAndSettle();
    expect(state.told, isEmpty);
    expect(panelStack.panels, hasLength(1));
    expect(panel(tester), place.shift(const Offset(0, -3000)));
    scroll.jumpTo(50);
    await tester.pumpAndSettle();
    expect(tester.state<SettingState>(setting), state);
    expect(panel(tester), place.shift(const Offset(0, -50)));
  });

  for (final (axis, reverse, away) in const [
    (Axis.vertical, false, Offset(0, -1)),
    (Axis.vertical, true, Offset(0, 1)),
    (Axis.horizontal, false, Offset(-1, 0)),
  ]) {
    testWidgets('goes on with the list, also when it is longer than what that '
        'builds: ${axis.name}${reverse ? ', reversed' : ''}', (tester) async {
      final scroll = await show(tester, axis: axis, reverse: reverse);
      // As far as the trigger is out of the window.
      scroll.jumpTo(400);
      await tester.pumpAndSettle();
      var place = panel(tester);
      for (var step = 0; step < 12; step++) {
        scroll.jumpTo(scroll.offset + 50);
        await tester.pump();
        expect(
          panel(tester).topLeft,
          within(distance: 1e-6, from: place.topLeft + away * 50),
          reason: 'at ${scroll.offset}, in the same frame',
        );
        place = panel(tester);
      }
    });
  }

  testWidgets('lets go of its row when it closes there', (tester) async {
    final scroll = await show(tester);
    final state = tester.state<SettingState>(setting);
    scroll.jumpTo(3000);
    await tester.pumpAndSettle();
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect(state.told, [false]);
    expect(state.mounted, isFalse);
    expect(panelStack.panels, isEmpty);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('a closed one keeps no row', (tester) async {
    final scroll = await show(tester);
    final state = tester.state<SettingState>(setting);
    await pressEscape(tester);
    await tester.pumpAndSettle();
    scroll.jumpTo(3000);
    await tester.pumpAndSettle();
    expect(state.mounted, isFalse);
  });
}
