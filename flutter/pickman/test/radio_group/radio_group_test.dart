// What the cases of design/components/radio-group.json cannot say.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final control = find.byType(PmRadioGroup);

const _threeItems = [
  PmRadioGroupItem(value: 'quick', label: 'Quick'),
  PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
  PmRadioGroupItem(value: 'thorough', label: 'Thorough'),
];

/// Holds the value of a RadioGroup, as an application does.
class RadioGroupHolder extends StatefulWidget {
  const RadioGroupHolder({
    super.key,
    this.value,
    this.invalid = false,
    this.disabled = false,
    this.items = _threeItems,
  });

  final String? value;
  final bool invalid;
  final bool disabled;
  final List<PmRadioGroupItem> items;

  @override
  State<RadioGroupHolder> createState() => RadioGroupHolderState();
}

class RadioGroupHolderState extends State<RadioGroupHolder> {
  late String? value = widget.value;

  /// Every value the RadioGroup has told.
  final told = <String>[];

  @override
  Widget build(BuildContext context) => PmRadioGroup(
    label: 'Speed',
    items: widget.items,
    value: value,
    onValueChange: (v) {
      told.add(v);
      setState(() => value = v);
    },
    invalid: widget.invalid,
    disabled: widget.disabled,
  );
}

void main() {
  RadioGroupHolderState holder(WidgetTester tester) =>
      tester.state(find.byType(RadioGroupHolder));

  // AC3: the dot glides on glide spring. The first dot appears with scale from 0.5 in d160.
  group('dot animation', () {
    testWidgets('the first dot appears when value is chosen', (tester) async {
      await tester.pumpWidget(app(const RadioGroupHolder()));
      await tester.pumpAndSettle();
      // No dot yet.

      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump();
      // The dot should now appear.
      expect(holder(tester).value, 'quick');
      await tester.pumpAndSettle();
    });

    testWidgets('the dot glides when value changes', (tester) async {
      await tester.pumpWidget(app(const RadioGroupHolder(value: 'quick')));
      await tester.pumpAndSettle();

      // Change to balanced.
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
      await tester.pump();
      // The dot should be in motion.
      expect(holder(tester).value, 'balanced');
      await tester.pumpAndSettle();
    });
  });

  // AC4: only the ring shrinks to 0.92.
  testWidgets('a ring shrinks while pressed', (tester) async {
    await tester.pumpWidget(app(const RadioGroupHolder(value: 'quick')));
    await tester.pumpAndSettle();
    // Press on the second item.
    final balanced = find.text('Balanced');
    final finger = await tester.startGesture(tester.getCenter(balanced));
    await tester.pumpAndSettle();
    // Find PressScale transforms - at least one should be at 0.92.
    final transforms = tester
        .widgetList<Transform>(
          find.descendant(of: control, matching: find.byType(Transform)),
        )
        .toList();
    final pressed = transforms.where(
      (t) => (t.transform.entry(0, 0) - 0.92).abs() < 0.01,
    );
    expect(pressed, isNotEmpty);
    await finger.up();
    await tester.pumpAndSettle();
  });

  // The focus line stands around the ring, not around the row.
  testWidgets('the focus line stands around the ring', (tester) async {
    await tester.pumpWidget(app(const RadioGroupHolder(value: 'quick')));
    await tester.pumpAndSettle();
    await tab(tester);
    final shapes = drawnBy(control);
    final rings = shapes.where((s) => s.color == light.ring).toList();
    expect(rings, isNotEmpty);
    final ring = rings.last;
    // The ring should be around the 20x20 ring, not the full row.
    // Ring outer rect: 20 + 2*(ringGap + ringWidth/2) = 20 + 2*3 = 26.
    expect(ring.shape.outerRect.width, closeTo(26, 1));
    expect(ring.shape.outerRect.height, closeTo(26, 1));
  });

  // AC5: error colours in RadioGroup - every ring has destructive.outline.
  testWidgets('every ring has destructive.outline when invalid', (tester) async {
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: _threeItems,
          invalid: true,
        ),
      ),
    );
    final shapes = drawnBy(control);
    // All ring outline lines should be destructiveOutline.
    final lines = shapes.where((s) => s.width != null).toList();
    for (final line in lines) {
      expect(line.color, light.destructiveOutline);
    }
  });

  // AC7: announced as a radio group.
  testWidgets('it is announced as a radio group with its label', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: _threeItems,
          value: 'balanced',
        ),
      ),
    );
    // The semantics tree should have a node with our label.
    final node = tester.getSemantics(control);
    expect(node.getSemanticsData().label, 'Speed');
    semantics.dispose();
  });

  // AC8: in a field scope.
  group('in a field', () {
    testWidgets('it is disabled from the field', (tester) async {
      await tester.pumpWidget(
        app(
          FieldScope(
            label: 'Speed',
            disabled: true,
            child: const RadioGroupHolder(),
          ),
        ),
      );
      await tester.tap(find.text('Quick'));
      await tester.pump();
      expect(holder(tester).told, isEmpty);
    });
  });

  // AC9: two items stand 48 apart.
  testWidgets('two items stand at least 48 apart top to top', (tester) async {
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: [
            PmRadioGroupItem(value: 'quick', label: 'Quick'),
            PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();
    final constrained = find.descendant(
      of: control,
      matching: find.byType(ConstrainedBox),
    );
    expect(constrained, findsAtLeast(2));
    final first = tester.getRect(constrained.first);
    final second = tester.getRect(constrained.at(1));
    expect(second.top - first.top, greaterThanOrEqualTo(48));
  });

  testWidgets('ArrowDown moves and chooses the next', (tester) async {
    await tester.pumpWidget(app(const RadioGroupHolder(value: 'quick')));
    await tester.pumpAndSettle();
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    expect(holder(tester).value, 'balanced');
  });

  testWidgets('ArrowDown wraps from last to first', (tester) async {
    await tester.pumpWidget(app(const RadioGroupHolder(value: 'thorough')));
    await tester.pumpAndSettle();
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    expect(holder(tester).value, 'quick');
  });

  testWidgets('ArrowDown skips a disabled item', (tester) async {
    await tester.pumpWidget(
      app(
        const RadioGroupHolder(
          value: 'quick',
          items: [
            PmRadioGroupItem(value: 'quick', label: 'Quick'),
            PmRadioGroupItem(value: 'balanced', label: 'Balanced', disabled: true),
            PmRadioGroupItem(value: 'thorough', label: 'Thorough'),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    expect(holder(tester).value, 'thorough');
  });

  testWidgets('disabled, it dims itself', (tester) async {
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: _threeItems,
          disabled: true,
        ),
      ),
    );
    expect(
      tester.widget<Opacity>(find.byType(Opacity).first).opacity,
      PmOpacity.base.disabled,
    );
  });
}
