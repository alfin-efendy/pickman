// The frame of a text field with an Input Group in mind: what the Input in it leaves to the group, and what
// it tells it.

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/input/look.g.dart';
import 'package:pickman/src/shared/field_scope.dart';
import 'package:pickman/src/shared/input_group_scope.dart';
import 'package:pickman/src/shared/look.dart';
import 'package:pickman/src/shared/text_frame.dart';

import 'stage.dart';
import 'text_stage.dart';

final control = find.byType(PmInput);
final group = find.byType(Group);

/// A frame with an Input, a text and a Button, as an Input Group has them.
class Group extends StatefulWidget {
  const Group(this.input, {super.key});

  final Widget input;

  @override
  State<Group> createState() => GroupState();
}

class GroupState extends State<Group> {
  final input = GroupedInput();

  /// What the group read of its Input each time that it was told of a change.
  final told = <({bool focus, bool error, bool disabled})>[];

  @override
  void initState() {
    super.initState();
    input.addListener(() {
      told.add((
        focus: input.hasFocus,
        error: input.hasError,
        disabled: input.isDisabled,
      ));
      setState(() {});
    });
  }

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = InputLook(theme.colors, theme.text, theme.iconScale);
    return TextFrame(
      input: input,
      look: TextFrameLook(
        height: look.controlHeight(),
        padding: EdgeInsets.symmetric(horizontal: look.controlPaddingX()),
        ownWidth: InputLook.ownWidth,
        radius: look.controlRadius(),
        line: look.controlLine,
        lineWidth: look.controlLineWidth,
        lineMotion: InputLook.controlLineMotion,
        ring: look.controlRing,
        ringWidth: look.controlRingWidth(),
        ringGap: look.controlRingGap(),
        ringMotion: InputLook.controlRingMotion,
        opacity: look.controlOpacity,
        xMotion: InputLook.controlXMotion,
      ),
      child: Row(
        children: [
          GestureDetector(onTap: input.takeCaret, child: const Text('\$')),
          Expanded(
            child: InputGroupScope(input: input, child: widget.input),
          ),
          PmButton(
            label: 'Reset',
            size: PmButtonSize.sm,
            disabled: input.isDisabled,
          ),
        ],
      ),
    );
  }
}

Widget show(PmInput input, {bool reduced = false}) =>
    page(SizedBox(width: 400, child: Group(input)), reduced: reduced);

void main() {
  const limit = PmInput(label: 'Daily limit', value: '25');
  const wrong = PmInput(label: 'Daily limit', value: '25', invalid: true);
  const shut = PmInput(label: 'Daily limit', value: '25', disabled: true);

  GroupState state(WidgetTester tester) => tester.state(group);
  bool focusOf(WidgetTester tester) => state(tester).input.hasFocus;

  testWidgets('an Input in a group has no frame and no padding', (
    tester,
  ) async {
    await tester.pumpWidget(show(wrong));
    await tester.tap(control);
    await tester.pumpAndSettle();
    expect(drawnBy(control), isEmpty);
    expect(
      tester.getRect(find.byType(EditableText)).left,
      tester.getRect(control).left,
    );
    // Its press area is as high as the frame.
    expect(tester.getSize(control).height, 48);
    expect(tester.getSize(group), const Size(400, 48));
  });

  testWidgets('the frame shows the focus of the Input and not of the Button', (
    tester,
  ) async {
    await tester.pumpWidget(show(limit));
    Line frame() {
      final first = drawnBy(group).first;
      return (color: first.color, width: first.width!);
    }

    expect(frame(), (color: light.border, width: 1.0));
    await tester.tap(control);
    await tester.pumpAndSettle();
    expect(focusOf(tester), isTrue);
    expect(frame(), (color: light.ring, width: 2.0));
    await tab(tester);
    await tester.pumpAndSettle();
    expect(focusOf(tester), isFalse);
    expect(frame(), (color: light.border, width: 1.0));
    expect(ringOf(find.byType(PmButton)), isNotNull);
    expect(state(tester).told, [
      (focus: true, error: false, disabled: false),
      (focus: false, error: false, disabled: false),
    ]);
  });

  testWidgets('an error moves the frame with all that stands in it, once', (
    tester,
  ) async {
    await tester.pumpWidget(show(limit));
    double x() => tester.getTopLeft(control).dx;
    double button() => tester.getTopLeft(find.byType(PmButton)).dx;
    final (start, start2) = (x(), button());
    await tester.pumpWidget(show(wrong));
    // In the same frame, and not in the next one.
    expect(state(tester).input.states.value, {LookState.error});
    for (final (index, place) in [0, -6, 6, -4, 4, -2, 0].indexed) {
      if (index > 0) await tester.pump(const Duration(milliseconds: 75));
      expect(x() - start, closeTo(place, 0.01));
      expect(button() - start2, closeTo(place, 0.01));
    }
    await tester.pumpAndSettle();
    expect(state(tester).told, [(focus: false, error: true, disabled: false)]);
    final [line, ring] = drawnBy(group).take(2).toList();
    expect(line.color, light.destructiveOutline);
    expect(ring.color, light.destructiveTintHover);
  });

  testWidgets('an error from the start is there in the first frame, still', (
    tester,
  ) async {
    await tester.pumpWidget(show(wrong));
    final x = tester.getTopLeft(control).dx;
    final [line, ring] = drawnBy(group).take(2).toList();
    expect(line.color, light.destructiveOutline);
    expect(ring.color, light.destructiveTintHover);
    for (var moment = 0; moment < 30; moment++) {
      await tester.pump(ms16);
      expect(tester.getTopLeft(control).dx, x);
    }
  });

  testWidgets('another Input that starts with an error stands still too', (
    tester,
  ) async {
    await tester.pumpWidget(show(limit));
    final x = tester.getTopLeft(control).dx;
    await tester.pumpWidget(
      show(
        const PmInput(key: ValueKey('other'), label: 'Other', invalid: true),
      ),
    );
    for (var moment = 0; moment < 30; moment++) {
      await tester.pump(ms16);
      expect(tester.getTopLeft(control).dx, x);
    }
    expect(state(tester).input.hasError, isTrue);
  });

  testWidgets('another Input that starts with an error ends a movement', (
    tester,
  ) async {
    await tester.pumpWidget(show(limit));
    final x = tester.getTopLeft(control).dx;
    await tester.pumpWidget(show(wrong));
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx - x, closeTo(-6, 0.01));
    await tester.pumpWidget(
      show(
        const PmInput(key: ValueKey('other'), label: 'Other', invalid: true),
      ),
    );
    // Its place at once, and for as long as the movement would have lasted.
    for (var moment = 0; moment < 30; moment++) {
      expect(tester.getTopLeft(control).dx, x);
      await tester.pump(ms16);
    }
    // An error of its own that appears moves it as any other.
    const right = PmInput(key: ValueKey('other'), label: 'Other');
    await tester.pumpWidget(show(right));
    await tester.pumpWidget(
      show(
        const PmInput(key: ValueKey('other'), label: 'Other', invalid: true),
      ),
    );
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx - x, closeTo(-6, 0.01));
  });

  testWidgets('a group may go, or change its place, during a movement', (
    tester,
  ) async {
    final key = GlobalKey();
    Widget at(Alignment place, PmInput input) => page(
      Align(
        key: ValueKey(place),
        alignment: place,
        child: SizedBox(width: 400, child: Group(input, key: key)),
      ),
    );
    await tester.pumpWidget(at(Alignment.topLeft, limit));
    await tester.pumpWidget(at(Alignment.topLeft, wrong));
    await tester.pump(const Duration(milliseconds: 75));
    await tester.pumpWidget(at(Alignment.bottomLeft, wrong));
    expect(tester.takeException(), isNull);
    // It still hears its Input in the new place.
    await tester.pumpWidget(at(Alignment.bottomLeft, limit));
    await tester.pumpAndSettle();
    expect(drawnBy(group).first.color, light.border);
    final x = tester.getTopLeft(control).dx;
    await tester.pumpWidget(at(Alignment.bottomLeft, wrong));
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx - x, closeTo(-6, 0.01));
    await tester.pumpWidget(const SizedBox.shrink());
    expect(tester.takeException(), isNull);
  });

  testWidgets('a moving group keeps its movement only for the same Input', (
    tester,
  ) async {
    final key = GlobalKey();
    Widget at(Alignment place, PmInput input) => page(
      Align(
        key: ValueKey(place),
        alignment: place,
        child: SizedBox(width: 400, child: Group(input, key: key)),
      ),
    );
    await tester.pumpWidget(at(Alignment.topLeft, limit));
    final x = tester.getTopLeft(control).dx;
    await tester.pumpWidget(at(Alignment.topLeft, wrong));
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx - x, closeTo(-6, 0.01));
    await tester.pumpWidget(at(Alignment.bottomLeft, wrong));
    expect(tester.getTopLeft(control).dx - x, closeTo(-6, 0.01));
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx - x, closeTo(6, 0.01));
    await tester.pumpWidget(
      at(
        Alignment.topLeft,
        const PmInput(key: ValueKey('other'), label: 'Other', invalid: true),
      ),
    );
    expect(tester.getTopLeft(control).dx, x);
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.getTopLeft(control).dx, x);
    expect(state(tester).input.hasError, isTrue);
  });

  testWidgets('an Input that comes before the old one goes is another one', (
    tester,
  ) async {
    // Flutter builds the new one of a row first, so the group never stands without an Input.
    final input = GroupedInput();
    addTearDown(input.dispose);
    final told = <Set<LookState>?>[];
    input.states.addListener(() => told.add(input.states.value));
    Widget row(String name, {required bool invalid}) => page(
      InputGroupScope(
        input: input,
        child: Row(
          children: [
            const Text('\$'),
            Expanded(
              key: ValueKey(name),
              child: PmInput(label: name, invalid: invalid),
            ),
            const Text('USD'),
          ],
        ),
      ),
    );
    await tester.pumpWidget(row('one', invalid: false));
    expect(told, [isEmpty]);
    await tester.pumpWidget(row('two', invalid: true));
    expect(told, [
      isEmpty,
      isNull,
      {LookState.error},
    ]);
  });

  testWidgets('a disabled Input dims the frame once, in the first frame', (
    tester,
  ) async {
    await tester.pumpWidget(show(shut));
    expect(dimsOf(tester, control), isEmpty);
    expect(dimsOf(tester, group).first, PmOpacity.base.disabled);
    await tester.pump();
    expect(state(tester).told, [(focus: false, error: false, disabled: true)]);
    expect(tester.widget<PmButton>(find.byType(PmButton)).disabled, isTrue);
    state(tester).input.takeCaret();
    await tester.pump();
    expect(focusOf(tester), isFalse);
    expect(tester.testTextInput.isVisible, isFalse);
  });

  testWidgets('a Field around the group gives the Input its error and more', (
    tester,
  ) async {
    await tester.pumpWidget(
      page(
        const FieldScope(
          label: 'Daily limit',
          error: 'Enter an amount.',
          disabled: true,
          child: SizedBox(width: 400, child: Group(PmInput())),
        ),
      ),
    );
    await tester.pump();
    expect(state(tester).told, [(focus: false, error: true, disabled: true)]);
    // The Field dims it all.
    expect(dimsOf(tester, group), isNot(contains(0)));
    expect(
      tester
          .widgetList<FadeTransition>(
            find.descendant(of: group, matching: find.byType(FadeTransition)),
          )
          .first
          .opacity
          .value,
      1,
    );
  });

  testWidgets('a press beside the text puts the caret into the Input', (
    tester,
  ) async {
    for (final platform in [...TargetPlatformVariant.all().values]) {
      debugDefaultTargetPlatformOverride = platform;
      await tester.pumpWidget(show(limit));
      await tester.tap(find.text('\$'));
      await tester.pump();
      expect(focusOf(tester), isTrue);
      expect(tester.testTextInput.isVisible, isTrue);
      // The caret, and not all of the text as with Tab.
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 2));
      await tester.pumpWidget(const SizedBox.shrink());
      debugDefaultTargetPlatformOverride = null;
    }
  });

  testWidgets('a press beside a text that is selected leaves only the caret', (
    tester,
  ) async {
    const words = PmInput(label: 'Search', value: 'first second');
    Future<void> pressBeside() async {
      await tester.tap(find.text('\$'));
      await tester.pump(kDoubleTapTimeout);
    }

    await tester.pumpWidget(show(words));
    await tester.tap(control);
    await tester.pump(kDoubleTapTimeout);
    for (final (selection, caret) in [
      // As with Ctrl+A: the next letter would replace it all.
      (const TextSelection(baseOffset: 0, extentOffset: 12), 12),
      // Where the selection ended, in both directions.
      (const TextSelection(baseOffset: 2, extentOffset: 5), 5),
      (const TextSelection(baseOffset: 5, extentOffset: 2), 2),
      // The caret alone stays where it is.
      (const TextSelection.collapsed(offset: 4), 4),
    ]) {
      tester.editable.userUpdateTextEditingValue(
        tester.shown.copyWith(selection: selection),
        SelectionChangedCause.keyboard,
      );
      await tester.pump();
      await pressBeside();
      final now = tester.shown.selection;
      expect(
        (now.baseOffset, now.extentOffset),
        (caret, caret),
        reason: '$selection',
      );
      expect(focusOf(tester), isTrue);
      expect(tester.testTextInput.isVisible, isTrue);
    }

    // Also when the selection waits in a field that has lost the focus.
    tester.editable.userUpdateTextEditingValue(
      tester.shown.copyWith(
        selection: const TextSelection(baseOffset: 0, extentOffset: 12),
      ),
      SelectionChangedCause.keyboard,
    );
    FocusManager.instance.primaryFocus!.unfocus();
    await tester.pumpAndSettle();
    expect(focusOf(tester), isFalse);
    await pressBeside();
    expect(focusOf(tester), isTrue);
    expect(tester.shown.selection.isCollapsed, isTrue);
  }, variant: TargetPlatformVariant.all());

  testWidgets('a press beside the text leaves a composition whole', (
    tester,
  ) async {
    await tester.pumpWidget(show(const PmInput(label: 'Search')));
    await tester.tap(control);
    await tester.pump();
    const inWork = TextRange(start: 0, end: 2);
    tester.editable.updateEditingValue(
      const TextEditingValue(
        text: 'かな',
        selection: TextSelection.collapsed(offset: 2),
        composing: inWork,
      ),
    );
    await tester.tap(find.text('\$'));
    expect(tester.shown.composing, inWork);
  });

  testWidgets('a mouse over the frame shows on its line', (tester) async {
    await tester.pumpWidget(show(limit));
    await hoverOver(tester, tester.getCenter(find.text('\$')));
    await tester.pumpAndSettle();
    expect(drawnBy(group).first.color, light.borderStrong);
  });

  testWidgets('a group whose Input goes away is told of it', (tester) async {
    await tester.pumpWidget(show(wrong));
    await tester.pumpWidget(
      page(const SizedBox(width: 400, child: Group(SizedBox()))),
    );
    await tester.pump();
    expect(state(tester).input.states.value, isNull);
    expect(state(tester).told.last, (
      focus: false,
      error: false,
      disabled: false,
    ));
    await tester.pumpWidget(const SizedBox.shrink());
    expect(tester.takeException(), isNull);
  });
}

typedef Line = ({Color color, double width});
