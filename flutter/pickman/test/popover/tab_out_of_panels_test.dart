// Tab at the end of a panel whose trigger stands in another panel: as on the web and in egui, it goes on after that
// trigger, and out of the outer panel too where that has nothing more.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'application.dart';

void main() {
  /// So many Popovers, each in the panel of the one before, and a Button behind them all. The innermost holds an
  /// Input. Behind the trigger of the last one of them may stand another Button, or its trigger is disabled.
  Future<List<String>> open(
    WidgetTester tester, {
    int depth = 2,
    bool hasMore = false,
    ValueNotifier<bool>? isOff,
  }) async {
    final told = <String>[];
    Widget popover(int number) {
      final inner = number == depth
          ? const PmInput(label: 'Note')
          : popover(number + 1);
      final trigger = PmButton(label: 'Open $number');
      return PmPopover(
        label: 'Panel $number',
        onOpenChange: (open) => told.add('$number $open'),
        trigger: number == depth && isOff != null
            ? ValueListenableBuilder(
                valueListenable: isOff,
                builder: (context, isOff, _) =>
                    PmButton(label: 'Open $number', disabled: isOff),
              )
            : trigger,
        content: number == depth - 1 && hasMore
            ? Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  inner,
                  const PmButton(label: 'More'),
                ],
              )
            : inner,
      );
    }

    await tester.pumpWidget(
      page(
        Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              popover(1),
              const PmButton(label: 'Behind'),
            ],
          ),
        ),
      ),
    );
    for (var number = 1; number <= depth; number++) {
      await tester.tap(button('Open $number'));
      await tester.pumpAndSettle();
    }
    expect(focusedNow(), 'Note');
    told.clear();
    return told;
  }

  for (final depth in [2, 3]) {
    testWidgets('one Tab closes $depth panels when each trigger is the last '
        'control of the one around', (tester) async {
      final told = await open(tester, depth: depth);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      expect(told, [for (var at = depth; at > 0; at--) '$at false']);
      expect(focusedNow(), 'Behind');
      expect(button('Open 2'), findsNothing);
    });
  }

  testWidgets('it closes the inner one alone when the outer one has a control '
      'behind the trigger', (tester) async {
    final told = await open(tester, hasMore: true);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    expect(told, ['2 false']);
    expect(focusedNow(), 'More');
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    expect(told, ['2 false', '1 false']);
    expect(focusedNow(), 'Behind');
  });

  testWidgets('Shift+Tab goes to the trigger and leaves the outer one open', (
    tester,
  ) async {
    final told = await open(tester);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    expect(told, ['2 false']);
    expect(focusedNow(), 'Open 2');
  });

  testWidgets('a trigger that became disabled is passed by', (tester) async {
    for (final (hasMore, closed, focused) in [
      (true, ['2 false'], 'More'),
      (false, ['2 false', '1 false'], 'Behind'),
    ]) {
      final isOff = ValueNotifier(false);
      addTearDown(isOff.dispose);
      final told = await open(tester, hasMore: hasMore, isOff: isOff);
      isOff.value = true;
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      expect(told, closed);
      expect(focusedNow(), focused);
      await tester.pumpWidget(const SizedBox());
    }
  });
}
