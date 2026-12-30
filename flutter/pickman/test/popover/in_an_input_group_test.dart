// What an Input Group and a Field say to their Input, and a panel that opens from within them.

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart' show frameOf;
import 'application.dart';

Finder input(String label) =>
    find.byWidgetPredicate((one) => one is PmInput && one.label == label);

/// A group whose Input stands beside a Popover, which is open and holds an Input of its own.
Widget besideInput(PmInput outer, PmInput inner) => PmInputGroup(
  start: r'$',
  input: Row(
    children: [
      Expanded(child: outer),
      Setting(open: true, content: SizedBox(width: 200, child: inner)),
    ],
  ),
);

/// The same with the Popover on one of the Buttons of the group.
Widget besideGroup(PmInput outer, PmInput inner) => PmInputGroup(
  start: r'$',
  input: outer,
  endButtons: [
    Setting(open: true, content: SizedBox(width: 200, child: inner)),
  ],
);

void main() {
  for (final (name, group) in [
    ('beside its Input', besideInput),
    ('on one of its Buttons', besideGroup),
  ]) {
    testWidgets('an Input in a panel that opens $name is one of its own', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      Future<void> show(PmInput outer, PmInput inner) async {
        await tester.pumpWidget(
          page(
            Center(
              child: SizedBox(
                width: 500,
                child: PmField(
                  label: 'Daily limit',
                  description: 'Sessions stop here.',
                  control: group(outer, inner),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
      }

      const outer = PmInput(label: 'Outer', value: '25');
      await show(outer, const PmInput(label: 'Inner', value: '1'));
      // It draws its frame, as wide as the panel lets it.
      expect(frameOf(input('Inner')).line.width, isPositive);
      expect(tester.getSize(input('Inner')), const Size(200, 48));
      expect(drawnBy(input('Outer')), isEmpty);
      final data = announcedAs(tester, 'Inner');
      expect(data.hint, '');
      expect(announcedAs(tester, 'Daily limit').hint, r'$ Sessions stop here.');

      // The states of each stay its own.
      final frame = drawnBy(find.byType(PmInputGroup)).first.color;
      await show(
        outer,
        const PmInput(label: 'Inner', value: '1', invalid: true),
      );
      expect(frameOf(input('Inner')).line.color, light.destructiveOutline);
      expect(drawnBy(find.byType(PmInputGroup)).first.color, frame);
      await tester.tap(input('Inner'));
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inner');
      expect(drawnBy(find.byType(PmInputGroup)).first.color, frame);
      semantics.dispose();
    });
  }

  testWidgets('an Input Group in a panel of an Input Group is one of its own', (
    tester,
  ) async {
    final told = <String>[];
    await tester.pumpWidget(
      page(
        Center(
          child: SizedBox(
            width: 500,
            child: PmInputGroup(
              input: const PmInput(label: 'Outer'),
              endButtons: [
                Setting(
                  open: true,
                  content: SizedBox(
                    width: 200,
                    child: PmInputGroup(
                      input: const PmInput(label: 'Inner', disabled: true),
                      endButtons: [Beside('Go', told, size: PmButtonSize.sm)],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    // Only the inner one is disabled.
    await tester.tap(button('Go'), warnIfMissed: false);
    expect(told, isEmpty);
    await tester.tap(button('Settings'));
    await tester.pumpAndSettle();
    expect(tester.state<SettingState>(find.byType(Setting)).told, [false]);
  });

  testWidgets('a panel in a group stays as it is when the Input is disabled', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    final told = <String>[];
    Widget at({required bool disabled}) => page(
      Center(
        child: SizedBox(
          width: 500,
          child: PmInputGroup(
            input: LayoutBuilder(
              builder: (_, _) => PmInput(label: 'Outer', disabled: disabled),
            ),
            endButtons: [Setting(open: true, content: Beside('Go', told))],
          ),
        ),
      ),
    );
    await tester.pumpWidget(at(disabled: false));
    await tester.pumpAndSettle();
    await tester.tap(button('Go'));
    await tester.pumpAndSettle();
    expect(focusedLabel(tester), 'Go');
    told.clear();
    final finger = await tester.startGesture(tester.getCenter(button('Go')));
    await tester.pumpWidget(at(disabled: true));
    expect(focusedLabel(tester), 'Go');
    await finger.up();
    expect(told, ['Go']);
    await tester.pumpAndSettle();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    expect(told, ['Go', 'Go']);
    semantics.dispose();
  });

  testWidgets(
    'a press anywhere in a group closes a panel that is open elsewhere',
    (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(open: true, content: box(100, 40)),
              const SizedBox(height: 200),
              const SizedBox(
                width: 400,
                child: PmInputGroup(
                  start: 'from',
                  input: PmInput(label: 'Outside'),
                  end: 'per day',
                ),
              ),
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();
      final setting = tester.state<SettingState>(find.byType(Setting));
      final frame = tester.getRect(find.byType(PmInputGroup));
      for (final point in [
        tester.getCenter(find.text('from')),
        tester.getCenter(find.text('per day')),
        tester.getCenter(input('Outside')),
        frame.centerRight - const Offset(8, 0),
      ]) {
        setting.told.clear();
        await tester.tapAt(point);
        await tester.pumpAndSettle();
        // That press only closes it, and the next one is for the Input.
        expect(setting.told, [false], reason: '$point');
        expect(focusedLabel(tester), isNot('Outside'));
        await tester.tapAt(point);
        await tester.pumpAndSettle();
        expect(focusedLabel(tester), 'Outside');
        setting.set(open: true);
        await tester.pumpAndSettle();
      }
      semantics.dispose();
    },
  );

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

    for (final (name, field) in <(String, Widget)>[
      ('an Input', const PmInput(label: 'Outside')),
      ('a Textarea', const PmTextarea(label: 'Outside')),
      (
        'an Input Group',
        const PmInputGroup(
          input: PmInput(label: 'Outside'),
          end: 'per day',
        ),
      ),
      ('a Field', const PmField(label: 'Outside', control: PmInput())),
    ]) {
      testWidgets('$name outside of a panel closes that, and that alone', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          page(
            Column(
              children: [
                const Setting(
                  open: true,
                  content: SizedBox(
                    width: 200,
                    child: PmInput(label: 'Inside'),
                  ),
                ),
                const SizedBox(height: 200),
                SizedBox(width: 300, child: field),
              ],
            ),
          ),
        );
        await tester.pumpAndSettle();
        final setting = tester.state<SettingState>(find.byType(Setting));
        // The one in the panel takes the press.
        await press(tester, 'Inside');
        expect(focusedLabel(tester), 'Inside');
        expect(setting.told, isEmpty);

        await press(tester, 'Outside');
        expect(setting.told, [false]);
        expect(focusedLabel(tester), isNot('Outside'));
        await press(tester, 'Outside');
        expect(focusedLabel(tester), 'Outside');
        expect(setting.told, [false]);
        semantics.dispose();
      });
    }
  });
}
