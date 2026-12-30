// Who holds whether a Popover is open, and what the application is told of it.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';

import '../shared/stage.dart';
import 'application.dart';

void main() {
  final trigger = button('Settings');
  bool isThere() => find.byType(PanelBody).evaluate().isNotEmpty;

  Widget alone({bool? open, ValueChanged<bool>? tell, bool isShown = true}) =>
      page(
        Center(
          child: PmPopover(
            open: open,
            onOpenChange: tell,
            trigger: isShown
                ? const PmButton(label: 'Settings')
                : const SizedBox(),
            label: 'Settings panel',
            content: box(100, 40),
          ),
        ),
      );

  group('without `open` it holds that itself', () {
    testWidgets('and still tells each change once', (tester) async {
      final told = <bool>[];
      await tester.pumpWidget(alone(tell: told.add));
      expect(isThere(), isFalse);
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      expect(
        [isThere(), told],
        [
          isTrue,
          [true],
        ],
      );
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(
        [isThere(), told],
        [
          isFalse,
          [true, false],
        ],
      );
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      expect(
        [isThere(), told],
        [
          isFalse,
          [true, false, true, false],
        ],
      );
    });

    testWidgets('also when nobody listens', (tester) async {
      await tester.pumpWidget(alone());
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
      await tester.tapAt(const Offset(5, 5));
      await tester.pumpAndSettle();
      expect([isThere(), panelStack.panels], [isFalse, isEmpty]);
    });

    testWidgets('and stays closed after its trigger has gone', (tester) async {
      final told = <bool>[];
      await tester.pumpWidget(alone(tell: told.add));
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      await tester.pumpWidget(alone(tell: told.add, isShown: false));
      await tester.pumpAndSettle();
      expect(
        [isThere(), told],
        [
          isFalse,
          [true, false],
        ],
      );
      await tester.pumpWidget(alone(tell: told.add));
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
    });

    testWidgets('from where the application left it', (tester) async {
      await tester.pumpWidget(alone(open: true));
      await tester.pumpAndSettle();
      await tester.pumpWidget(alone());
      await tester.pumpAndSettle();
      expect(isThere(), isTrue);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(isThere(), isFalse);
    });
  });

  testWidgets('with `open` given as no it opens only when that changes', (
    tester,
  ) async {
    final told = <bool>[];
    await tester.pumpWidget(alone(open: false, tell: told.add));
    await tester.tap(trigger);
    await tester.pumpAndSettle();
    await tester.tap(trigger);
    await tester.pumpAndSettle();
    expect(
      [isThere(), told],
      [
        isFalse,
        [true, true],
      ],
    );
  });
}
