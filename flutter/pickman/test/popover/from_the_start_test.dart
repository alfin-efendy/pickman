// A Popover that is open the first time that it is drawn: it stands there, and nobody has opened it.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/placed.dart';

import '../shared/stage.dart' show ms16, ringOf, tab;
import 'application.dart';

/// An Input that wants the focus as soon as it is there.
class Eager extends StatefulWidget {
  const Eager({super.key});

  @override
  State<Eager> createState() => _EagerState();
}

class _EagerState extends State<Eager> {
  final _focus = FocusNode();
  var _text = '';

  @override
  void initState() {
    super.initState();
    _focus.requestFocus();
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 200,
    child: PmInput(
      label: 'Name',
      value: _text,
      focusNode: _focus,
      onValueChange: (text) => setState(() => _text = text),
    ),
  );
}

void main() {
  SettingState setting(WidgetTester tester, [String name = 'Settings']) =>
      tester.state(
        find.byWidgetPredicate((one) => one is Setting && one.name == name),
      );

  /// The trigger and all that stands in the panel are below this.
  Finder popover(String name) => find.byWidgetPredicate(
    (one) => one is PmPopover && one.label == '$name panel',
  );

  bool isThere([String name = 'Settings']) => find
      .descendant(of: popover(name), matching: find.byType(PanelBody))
      .evaluate()
      .isNotEmpty;

  /// The panel as it is drawn now.
  ({Rect place, double opacity}) look(
    WidgetTester tester, [
    String name = 'Settings',
  ]) {
    final placed = find
        .descendant(of: popover(name), matching: find.byType(Placed))
        .first;
    Finder first(Type type) =>
        find.descendant(of: placed, matching: find.byType(type)).first;
    return (
      place: tester.getRect(first(RepaintBoundary)),
      opacity: tester.widget<Opacity>(first(Opacity)).opacity,
    );
  }

  /// Sees that a movement has just begun, and lets it go on for a while.
  Future<void> expectMoves(
    WidgetTester tester, {
    required double from,
    String name = 'Settings',
  }) async {
    expect(look(tester, name).opacity, from);
    await tester.pump(ms40);
    expect(look(tester, name).opacity, inExclusiveRange(0, 1));
  }

  for (final side in PmPopoverSide.values) {
    for (final reduced in [false, true]) {
      testWidgets('it stands at its place in the first frame, ${side.name}'
          '${reduced ? ', under reduced motion' : ''}', (tester) async {
        await tester.pumpWidget(
          page(at(300, 250, Setting(open: true, side: side)), reduced: reduced),
        );
        final trigger = tester.getRect(button('Settings'));
        final first = look(tester);
        expect(first.opacity, 1);
        expect(switch (side) {
          PmPopoverSide.top => trigger.top - first.place.bottom,
          PmPopoverSide.bottom => first.place.top - trigger.bottom,
          PmPopoverSide.left => trigger.left - first.place.right,
          PmPopoverSide.right => first.place.left - trigger.right,
        }, 8);
        for (var frame = 0; frame < 15; frame++) {
          await tester.pump(ms16);
          expect(look(tester), first);
          expect(focusedNow(), isNull);
        }
        expect(setting(tester).told, isEmpty);

        // The place is that of one that has opened and come to rest.
        setting(tester).set(open: false);
        await tester.pumpAndSettle();
        setting(tester).set(open: true);
        await tester.pumpAndSettle();
        expect(look(tester), first);
      });
    }
  }

  testWidgets('one that comes onto the page later leaves the focus where it '
      'was', (tester) async {
    final other = FocusNode();
    addTearDown(other.dispose);
    Widget show({required bool hasPopover}) => page(
      Column(
        children: [
          PmButton(label: 'Elsewhere', focusNode: other),
          if (hasPopover) const Setting(open: true),
        ],
      ),
    );
    await tester.pumpWidget(show(hasPopover: false));
    await tab(tester);
    expect(focusedNow(), 'Elsewhere');
    await tester.pumpWidget(show(hasPopover: true));
    final first = look(tester);
    expect(first.opacity, 1);
    for (var frame = 0; frame < 15; frame++) {
      expect(look(tester), first);
      expect(focusedNow(), 'Elsewhere');
      expect(ringOf(button('Reset')), isNull);
      await tester.pump(ms16);
    }
    expect(setting(tester).told, isEmpty);
  });

  group('from then on it is as any other:', () {
    Widget three({bool isDisabled = false}) => page(
      Column(
        children: [
          const PmButton(label: 'Before'),
          Setting(open: true, isDisabled: isDisabled),
          const PmButton(label: 'After'),
        ],
      ),
    );

    testWidgets('Escape closes it with its motion, and the next opening moves '
        'and takes the focus', (tester) async {
      await tester.pumpWidget(three());
      await pressEscape(tester);
      expect(setting(tester).told, [false]);
      await expectMoves(tester, from: 1);
      expect(focusedNow(), isNull);
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isFalse, null]);

      await tester.tap(button('Settings'));
      await tester.pump();
      expect(focusedNow(), 'Reset');
      await expectMoves(tester, from: 0);
      await tester.pumpAndSettle();
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(focusedNow(), 'Settings');
      expect(setting(tester).told, [false, true, false]);
    });

    testWidgets('a press outside closes it once', (tester) async {
      await tester.pumpWidget(three());
      await tester.tapAt(const Offset(5, 500));
      await tester.pump();
      expect(setting(tester).told, [false]);
      await expectMoves(tester, from: 1);
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isFalse, null]);
    });

    testWidgets('a press on its trigger closes it', (tester) async {
      await tester.pumpWidget(three());
      await tester.tap(button('Settings'));
      await tester.pumpAndSettle();
      expect(setting(tester).told, [false]);
      expect(isThere(), isFalse);
    });

    testWidgets('a press in it gives that control the focus, and Escape gives '
        'it back', (tester) async {
      await tester.pumpWidget(three());
      await tester.tap(button('Apply'));
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isTrue, 'Apply']);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isFalse, 'Settings']);
    });

    testWidgets('Tab goes from the trigger into it, and out of it to what '
        'follows', (tester) async {
      await tester.pumpWidget(three());
      final seen = <String?>[];
      for (var step = 0; step < 4; step++) {
        await tab(tester);
        seen.add(focusedNow());
        expect(isThere(), isTrue);
      }
      expect(seen, ['Before', 'Settings', 'Reset', 'Apply']);
      expect(ringOf(button('Apply')), isNotNull);
      expect(setting(tester).told, isEmpty);
      await tab(tester);
      expect(focusedNow(), 'After');
      expect(setting(tester).told, [false]);
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isFalse, 'After']);
    });

    testWidgets('Shift and Tab go from its first control to the trigger', (
      tester,
    ) async {
      await tester.pumpWidget(three());
      for (var step = 0; step < 3; step++) {
        await tab(tester);
      }
      expect(focusedNow(), 'Reset');
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect([isThere(), focusedNow()], [isFalse, 'Settings']);
    });

    testWidgets('closed and opened again in the first frames it turns round, '
        'and has the focus', (tester) async {
      await tester.pumpWidget(three());
      setting(tester).set(open: false);
      await tester.pump();
      await expectMoves(tester, from: 1);
      final half = look(tester);
      setting(tester).set(open: true);
      await tester.pump();
      expect(look(tester), half);
      expect(focusedNow(), 'Reset');
      await tester.pump(ms16);
      expect(look(tester).opacity, inExclusiveRange(half.opacity, 1));
      await tester.pumpAndSettle();
      expect(look(tester).opacity, 1);
      expect(setting(tester).told, isEmpty);
    });

    testWidgets('closed and opened again without a frame between them it goes '
        'on standing there', (tester) async {
      await tester.pumpWidget(three());
      final first = look(tester);
      setting(tester)
        ..set(open: false)
        ..set(open: true);
      await tester.pump();
      expect([look(tester), focusedNow()], [first, null]);
    });

    testWidgets('beside a trigger that is disabled', (tester) async {
      await tester.pumpWidget(three(isDisabled: true));
      expect(look(tester).opacity, 1);
      expect(focusedNow(), isNull);
      await tester.tap(button('Reset'));
      await tester.pumpAndSettle();
      expect(focusedNow(), 'Reset');
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(setting(tester).told, [false]);
      expect([isThere(), focusedNow()], [isFalse, null]);
    });
  });

  testWidgets('of two that are both open from the start, none has the focus, '
      'and each Escape closes one', (tester) async {
    await tester.pumpWidget(
      page(
        Stack(
          children: [
            for (final (index, name) in ['One', 'Two'].indexed)
              Positioned(
                left: 100.0 + index * 350,
                top: 100,
                child: Setting(name: name, open: true),
              ),
          ],
        ),
      ),
    );
    for (final name in ['One', 'Two']) {
      expect(look(tester, name).opacity, 1, reason: name);
    }
    expect(focusedNow(), isNull);
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect([isThere('One'), isThere('Two')], [isTrue, isFalse]);
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect([isThere('One'), isThere('Two')], [isFalse, isFalse]);
    expect(focusedNow(), isNull);
    expect(setting(tester, 'One').told, [false]);
    expect(setting(tester, 'Two').told, [false]);
  });

  group('an inner one that is open from the start', () {
    Widget show({required bool open}) => page(
      at(
        100,
        100,
        Setting(
          name: 'Outer',
          open: open,
          content: const Setting(name: 'Inner', open: true),
        ),
      ),
    );

    testWidgets('stands there with its outer one', (tester) async {
      await tester.pumpWidget(show(open: true));
      for (final name in ['Outer', 'Inner']) {
        expect(look(tester, name).opacity, 1, reason: name);
        expect(
          look(tester, name).place.top,
          tester.getRect(button(name)).bottom + 8,
          reason: name,
        );
      }
      expect(focusedNow(), isNull);
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect([isThere('Outer'), isThere('Inner')], [isTrue, isFalse]);
    });

    testWidgets('leaves the focus to an outer one that opens', (tester) async {
      await tester.pumpWidget(show(open: false));
      await tester.tap(button('Outer'));
      await tester.pump();
      expect(focusedNow(), 'Inner', reason: 'the first in the outer');
      expect(look(tester, 'Inner').opacity, 1);
      await expectMoves(tester, from: 0, name: 'Outer');
      await tester.pumpAndSettle();
      expect(focusedNow(), 'Inner');
    });
  });

  testWidgets('one that goes with its page is there at once when that comes '
      'back', (tester) async {
    Widget show({required bool isShown}) => page(
      isShown
          ? const Center(child: Setting(open: true))
          : const Center(child: PmButton(label: 'Next page')),
    );
    await tester.pumpWidget(show(isShown: true));
    final first = look(tester);
    await tester.pumpWidget(show(isShown: false));
    await tester.pumpAndSettle();
    expect(isThere(), isFalse);
    await tester.pumpWidget(show(isShown: true));
    expect([look(tester), focusedNow()], [first, null]);
    expect(first.opacity, 1);
  });

  testWidgets('so is one of a tab whose state stays, when the application goes '
      'on wanting it open', (tester) async {
    Widget show(int index) => page(
      IndexedStack(
        index: index,
        children: const [
          Center(child: Setting(open: true, takes: false)),
          SizedBox(),
        ],
      ),
    );
    // Nobody has seen it yet here.
    await tester.pumpWidget(show(1));
    expect(isThere(), isFalse);
    await tester.pumpWidget(show(0));
    final first = look(tester);
    expect([first.opacity, focusedNow()], [1.0, null]);
    expect(setting(tester).told, isEmpty);

    await tester.pumpWidget(show(1));
    await tester.pumpAndSettle();
    expect(isThere(), isFalse);
    await tester.pumpWidget(show(0));
    expect([look(tester), focusedNow()], [first, null]);
    expect(setting(tester).told, [false]);

    // On its way out it does not jump, and it takes no focus either.
    await tester.pumpWidget(show(1));
    await tester.pumpWidget(show(1));
    await tester.pump(ms40);
    await tester.pumpWidget(show(0));
    final half = look(tester);
    expect(half.opacity, inExclusiveRange(0, 1));
    await tester.pump(ms16);
    expect(look(tester).opacity, inExclusiveRange(half.opacity, 1));
    await tester.pumpAndSettle();
    expect([look(tester), focusedNow()], [first, null]);
  });

  testWidgets('an Input in it that wants the focus by itself gets it, and '
      'Escape gives it to the trigger', (tester) async {
    await tester.pumpWidget(
      page(
        const Center(
          child: Setting(
            open: true,
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                PmButton(label: 'Reset'),
                Eager(),
              ],
            ),
          ),
        ),
      ),
    );
    expect(look(tester).opacity, 1);
    await tester.pump();
    tester.testTextInput.enterText('Ada');
    await tester.pumpAndSettle();
    expect(tester.widget<PmInput>(find.byType(PmInput)).value, 'Ada');
    expect(focusedNow(), 'Name');
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect([isThere(), focusedNow()], [isFalse, 'Settings']);
  });
}
