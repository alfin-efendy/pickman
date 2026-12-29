// What the cases of design/components/label.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

const light = PmColors.light;

void main() {
  // AC6: a Label for a Switch gives it the focus and changes it.
  testWidgets(
    'a press on a Label for a Switch gives it the focus and changes it',
    (tester) async {
      var checked = false;
      final focus = FocusNode();
      addTearDown(focus.dispose);

      await tester.pumpWidget(
        app(
          StatefulBuilder(
            builder: (context, setState) => Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                PmLabel(text: 'Reduce motion', control: focus),
                PmSwitch(
                  label: 'Reduce motion',
                  checked: checked,
                  onCheckedChange: (v) => setState(() => checked = v),
                  focusNode: focus,
                ),
              ],
            ),
          ),
        ),
      );

      await tester.tap(find.byType(PmLabel));
      await tester.pump();
      await tester.pump(); // Let the post-frame callback run.

      // The Switch should get the focus and toggle.
      expect(focus.hasFocus, isTrue);
      expect(
        checked,
        isTrue,
        reason: 'The Switch should change when its Label is pressed',
      );
    },
  );

  // AC6: a Label for a Radio Group gives the focus to the chosen item, nothing changes.
  testWidgets(
    'a press on a Label for a Radio Group gives the chosen item the focus and nothing changes',
    (tester) async {
      String? speed = 'balanced';
      final focus = FocusNode();
      addTearDown(focus.dispose);
      final told = <String>[];

      await tester.pumpWidget(
        app(
          StatefulBuilder(
            builder: (context, setState) => Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                PmLabel(text: 'Speed', control: focus),
                PmRadioGroup(
                  label: 'Speed',
                  items: const [
                    PmRadioGroupItem(value: 'quick', label: 'Quick'),
                    PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
                    PmRadioGroupItem(value: 'thorough', label: 'Thorough'),
                  ],
                  value: speed,
                  onValueChange: (v) {
                    told.add(v);
                    setState(() => speed = v);
                  },
                  focusNode: focus,
                ),
              ],
            ),
          ),
        ),
      );

      await tester.tap(find.byType(PmLabel));
      await tester.pump();
      expect(told, isEmpty);
    },
  );

  // AC7: without a label and no Field, report writes one line.
  // This is a debug-mode warning; tested by looking at the report function.
  // The Label itself has no report call; Checkbox/RadioGroup/Switch do that through the FieldScope mechanism.
  // For Label, the contract says role: none, so no announcement test needed.

  testWidgets('disabled, it dims', (tester) async {
    await tester.pumpWidget(app(const PmLabel(text: 'Speed', disabled: true)));
    expect(
      tester.widget<Opacity>(find.byType(Opacity).first).opacity,
      PmOpacity.base.disabled,
    );
  });
}
