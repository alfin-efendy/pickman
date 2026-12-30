// What the cases of design/components/label.json cannot say.

import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final label = find.byType(PmLabel);

/// What a screen reader gets by this name, which has to be the control and nothing beside it.
SemanticsData controlNamed(WidgetTester tester, String name) {
  final data = allAnnouncedAs(tester, name).single;
  expect(
    data.role == SemanticsRole.radioGroup ||
        data.flagsCollection.isChecked != CheckedState.none ||
        data.flagsCollection.isToggled != Tristate.none,
    isTrue,
    reason: '"$name" is no control',
  );
  return data;
}

void main() {
  late FocusNode node;
  setUp(() => node = FocusNode());
  tearDown(() => node.dispose());

  /// A Label with this text above, or below, a control.
  Widget named(
    Widget control, {
    String text = 'Named',
    bool isBelow = false,
    bool disabled = false,
  }) {
    final own = PmLabel(text: text, control: node, disabled: disabled);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 6,
      children: isBelow ? [control, own] : [own, control],
    );
  }

  testWidgets('a press on it gives a Switch the focus and changes it once', (
    tester,
  ) async {
    final told = <bool>[];
    await tester.pumpWidget(
      app(
        named(
          PmSwitch(
            label: 'Reduce motion',
            focusNode: node,
            onCheckedChange: told.add,
          ),
        ),
      ),
    );
    await tester.tap(label);
    await tester.pump();
    expect(node.hasPrimaryFocus, isTrue);
    expect(told, [true]);
    // The focus line is for the keyboard only.
    expect(
      drawnBy(find.byType(PmSwitch)).map((one) => one.color),
      isNot(contains(light.ring)),
    );
    await tester.pumpAndSettle();
  });

  testWidgets('it gives the chosen item of a Radio Group the focus and changes '
      'nothing', (tester) async {
    final semantics = tester.ensureSemantics();
    final told = <String>[];
    await tester.pumpWidget(
      app(
        named(
          PmRadioGroup(
            label: 'Speed',
            items: const [
              PmRadioGroupItem(value: 'quick', label: 'Quick'),
              PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
            ],
            value: 'balanced',
            onValueChange: told.add,
            focusNode: node,
          ),
        ),
      ),
    );
    await tester.tap(label);
    await tester.pump();
    expect(
      announcedAs(tester, 'Balanced').flagsCollection.isFocused,
      Tristate.isTrue,
    );
    expect(told, isEmpty);
    semantics.dispose();
  });

  testWidgets('it gives any other control the focus and presses nothing', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    final told = <Object>[];
    const items = [PmToggleGroupItem(value: 'a', label: 'One')];
    for (final control in [
      PmButton(
        label: 'Own',
        onPress: () => told.add('Button'),
        focusNode: node,
      ),
      PmToggle(label: 'Own', onPressedChange: told.add, focusNode: node),
      PmToggleGroup(
        label: 'Own',
        items: items,
        onValueChange: told.add,
        focusNode: node,
      ),
      PmToggleGroup.multiple(
        label: 'Own',
        items: items,
        onValueChange: told.add,
        focusNode: node,
      ),
      PmRadioGroup(
        label: 'Own',
        items: const [PmRadioGroupItem(value: 'a', label: 'One')],
        onValueChange: told.add,
        focusNode: node,
      ),
    ]) {
      await tester.pumpWidget(app(named(control)));
      node.unfocus();
      await tester.pump();
      await tester.tap(label);
      await tester.pumpAndSettle();
      expect(node.hasFocus, isTrue, reason: '$control');
      expect(told, isEmpty, reason: '$control');
      expect(allAnnouncedAs(tester, 'Named'), hasLength(1));
      await tester.pumpWidget(const SizedBox.shrink());
    }
    semantics.dispose();
  });

  testWidgets('a press on it changes a Checkbox once', (tester) async {
    final told = <bool>[];
    await tester.pumpWidget(
      app(
        named(
          PmCheckbox(label: 'Own', focusNode: node, onCheckedChange: told.add),
        ),
      ),
    );
    await tester.tap(label);
    await tester.pumpAndSettle();
    expect(node.hasPrimaryFocus, isTrue);
    expect(told, [true]);
  });

  testWidgets('a press on it counts only when it ends on it', (tester) async {
    final told = <bool>[];
    Widget at({double y = 0}) => app(
      Padding(
        padding: EdgeInsets.only(top: y),
        child: named(
          PmSwitch(label: 'Own', focusNode: node, onCheckedChange: told.add),
        ),
      ),
    );
    await tester.pumpWidget(at());
    final edge = tester.getRect(label).centerLeft;
    var finger = await tester.startGesture(edge + const Offset(2, 0));
    await finger.moveTo(edge - const Offset(3, 0));
    await finger.up();
    await tester.pump();
    expect(told, isEmpty);
    expect(node.hasFocus, isFalse);

    // Nor when it has gone away from under the finger.
    finger = await tester.startGesture(edge + const Offset(2, 0));
    await tester.pumpWidget(at(y: 200));
    await finger.up();
    await tester.pump();
    expect(told, isEmpty);

    await tester.pumpWidget(at());
    finger = await tester.startGesture(edge + const Offset(2, 0));
    await finger.moveTo(edge + const Offset(8, 0));
    await finger.up();
    await tester.pump();
    expect(told, [true]);
    expect(node.hasFocus, isTrue);
  });

  testWidgets('it does nothing while it or its control is disabled', (
    tester,
  ) async {
    for (final (own, others) in [(true, false), (false, true)]) {
      final told = <bool>[];
      await tester.pumpWidget(
        app(
          named(
            disabled: own,
            PmSwitch(
              label: 'Reduce motion',
              disabled: others,
              focusNode: node,
              onCheckedChange: told.add,
            ),
          ),
        ),
      );
      await tester.tap(label);
      await tester.pump();
      expect(told, isEmpty);
      expect(node.hasFocus, isFalse);
    }
  });

  group('its text takes the place of the name of', () {
    for (final isBelow in [false, true]) {
      final where = isBelow ? 'above it' : 'below it';
      testWidgets('a Checkbox $where', (tester) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          app(
            named(
              isBelow: isBelow,
              PmCheckbox(label: 'Own', labelHidden: true, focusNode: node),
            ),
          ),
        );
        await tester.pump();
        expect(
          controlNamed(tester, 'Named').flagsCollection.isChecked,
          CheckedState.isFalse,
        );
        expect(find.bySemanticsLabel('Own'), findsNothing);
        semantics.dispose();
      });
    }

    testWidgets('a Switch and a Radio Group, also when it changes and goes', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      for (final control in [
        PmSwitch(label: 'Own', focusNode: node),
        PmRadioGroup(
          label: 'Own',
          items: const [PmRadioGroupItem(value: 'a', label: 'One')],
          focusNode: node,
        ),
      ]) {
        await tester.pumpWidget(app(named(control)));
        await tester.pump();
        controlNamed(tester, 'Named');
        await tester.pumpWidget(app(named(control, text: 'Renamed')));
        await tester.pump();
        controlNamed(tester, 'Renamed');
        await tester.pumpWidget(
          app(Column(mainAxisSize: MainAxisSize.min, children: [control])),
        );
        await tester.pump();
        controlNamed(tester, 'Own');
        await tester.pumpWidget(const SizedBox.shrink());
      }
      semantics.dispose();
    });

    testWidgets('a Radio Group without a label, which is not reported then', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final reports = await reportsOf(() async {
        await tester.pumpWidget(
          app(
            named(
              isBelow: true,
              PmRadioGroup(
                items: const [PmRadioGroupItem(value: 'a', label: 'One')],
                focusNode: node,
              ),
            ),
          ),
        );
        await tester.pump();
      });
      expect(reports, isEmpty);
      controlNamed(tester, 'Named');
      semantics.dispose();
    });
  });

  for (final below in [false, true]) {
    testWidgets(
      'the name occurs once even in the frame a control comes or goes, label below: $below',
      (tester) async {
        final name = PmLabel(
          text: 'Named',
          control: node,
          key: const ValueKey('label'),
        );
        final control = PmSwitch(label: 'Own', focusNode: node);
        for (final present in [true, false, true]) {
          await tester.pumpWidget(
            app(
              Column(
                children: [
                  if (present && below) control,
                  name,
                  if (present && !below) control,
                ],
              ),
            ),
          );
          expect(allAnnouncedAs(tester, 'Named'), hasLength(1));
          await tester.pumpAndSettle();
          if (present) {
            controlNamed(tester, 'Named');
          } else {
            expect(allAnnouncedAs(tester, 'Named'), hasLength(1));
          }
        }
      },
    );
  }

  testWidgets('it is a plain text as long as no control says its text', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(app(const PmLabel(text: 'Alone')));
    expect(allAnnouncedAs(tester, 'Alone'), hasLength(1));

    // The control may come and go beside a Label that stays.
    Widget page(List<Widget> controls) => app(
      Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          PmLabel(text: 'Named', control: node),
          ...controls,
        ],
      ),
    );
    await tester.pumpWidget(page(const []));
    expect(allAnnouncedAs(tester, 'Named'), hasLength(1));
    await tester.pumpWidget(page([PmSwitch(label: 'Own', focusNode: node)]));
    await tester.pump();
    controlNamed(tester, 'Named');
    await tester.pumpWidget(page(const []));
    await tester.pump();
    expect(allAnnouncedAs(tester, 'Named'), hasLength(1));

    // Of two for one control the last one gives the name, and the other one can still be read.
    await tester.pumpWidget(
      page([
        PmLabel(text: 'Last', control: node),
        PmSwitch(label: 'Own', focusNode: node),
      ]),
    );
    await tester.pump();
    controlNamed(tester, 'Last');
    expect(allAnnouncedAs(tester, 'Named'), hasLength(1));
    semantics.dispose();
  });

  testWidgets('it says nothing itself that could be pressed', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(app(PmLabel(text: 'Named', control: node)));
    expect(
      announcedAs(tester, 'Named').hasAction(SemanticsAction.tap),
      isFalse,
    );
    semantics.dispose();
  });

  testWidgets('a press between it and a control that is smaller than a finger '
      'goes to the control, once', (tester) async {
    final told = <bool>[];
    await tester.pumpWidget(
      app(
        named(
          PmCheckbox(
            label: 'Terms',
            labelHidden: true,
            focusNode: node,
            onCheckedChange: told.add,
          ),
        ),
      ),
    );
    final text = tester.getRect(label);
    // The press area of the box of 32 goes 8 up, over the gap of 6 and 2 of the Label.
    for (final y in [text.bottom - 1, text.bottom + 3]) {
      told.clear();
      await tester.tapAt(Offset(text.left + 5, y));
      await tester.pump();
      expect(told, [true], reason: 'at $y');
    }
    await tester.pumpAndSettle();
  });

  testWidgets(
    'a press on it beside a control that it does not name goes to its '
    'own',
    (tester) async {
      final told = <String>[];
      await tester.pumpWidget(
        app(
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 6,
            children: [
              PmSwitch(
                label: 'Own',
                focusNode: node,
                onCheckedChange: (_) => told.add('own'),
              ),
              PmLabel(text: 'Named', control: node),
              PmCheckbox(
                label: 'Other',
                labelHidden: true,
                onCheckedChange: (_) => told.add('other'),
              ),
            ],
          ),
        ),
      );
      final text = tester.getRect(label);
      await tester.tapAt(Offset(text.left + 5, text.bottom - 1));
      expect(told, ['own']);
      await tester.pumpAndSettle();
    },
  );

  testWidgets('disabled, it is dimmed', (tester) async {
    await tester.pumpWidget(app(const PmLabel(text: 'Speed', disabled: true)));
    final text = tester.getRect(find.text('Speed'));
    final color = (await shownBy(tester))
        .at(text.centerLeft + const Offset(5, 0));
    expect(
      (color.r - light.background.r) /
          (light.foreground.r - light.background.r),
      closeTo(PmOpacity.base.disabled, 0.02),
    );
  });
}
