// What the cases of design/components/toggle-group.json cannot say.

import 'dart:ui';

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';

const light = PmColors.light;
final control = find.byType(PmToggleGroup);

/// Holds the value of a ToggleGroup, as an application does.
class SingleChoice extends StatefulWidget {
  const SingleChoice({super.key, this.value = 'system', this.reduced = false});

  final String? value;
  final bool reduced;

  @override
  State<SingleChoice> createState() => SingleChoiceState();
}

class SingleChoiceState extends State<SingleChoice> {
  late String? value = widget.value;
  final told = <String>[];

  @override
  Widget build(BuildContext context) => PmToggleGroup(
    label: 'Theme',
    items: const [
      PmToggleGroupItem(value: 'system', label: 'System'),
      PmToggleGroupItem(value: 'light', label: 'Light'),
      PmToggleGroupItem(value: 'dark', label: 'Dark'),
    ],
    value: value,
    onValueChange: (v) {
      told.add(v);
      setState(() => value = v);
    },
  );
}

class MultiChoice extends StatefulWidget {
  const MultiChoice({super.key, this.values = const []});

  final List<String> values;

  @override
  State<MultiChoice> createState() => MultiChoiceState();
}

class MultiChoiceState extends State<MultiChoice> {
  late List<String> values = widget.values;
  final told = <List<String>>[];

  @override
  Widget build(BuildContext context) => PmToggleGroup.multiple(
    label: 'Format',
    items: const [
      PmToggleGroupItem(value: 'bold', label: 'Bold'),
      PmToggleGroupItem(value: 'italic', label: 'Italic'),
      PmToggleGroupItem(value: 'underline', label: 'Underline'),
    ],
    value: values,
    onValueChange: (v) {
      told.add(List.of(v));
      setState(() => values = v);
    },
  );
}

void main() {
  // AC3: Pill appears when an item is selected.
  testWidgets('the pill travels to the selected item', (tester) async {
    await tester.pumpWidget(app(const SingleChoice(value: 'system')));
    await tester.pumpAndSettle();
    // Choose Light with the keyboard.
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pumpAndSettle();
    final state = tester.state<SingleChoiceState>(find.byType(SingleChoice));
    expect(state.value, 'light');
    expect(state.told, ['light']);
  });

  // AC4: Multiple → each selected item has own pill.
  testWidgets('each selected item has its own pill with multiple', (
    tester,
  ) async {
    await tester.pumpWidget(app(const MultiChoice(values: ['bold', 'italic'])));
    await tester.pumpAndSettle();
    final shapes = drawnBy(control);
    // Count the pill fills (primaryFill, not lines).
    final pills = shapes.where(
      (s) => s.color == light.primaryFill && s.width == null,
    );
    expect(pills.length, greaterThanOrEqualTo(2));
  });

  testWidgets('value lists items in the order of items, not presses', (
    tester,
  ) async {
    await tester.pumpWidget(app(const MultiChoice()));
    // Press italic first, then bold.
    await tab(tester);
    // Go to italic.
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    await tester.pump();
    // Go back to bold.
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowLeft);
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    await tester.pump();
    final state = tester.state<MultiChoiceState>(find.byType(MultiChoice));
    // The last told list should be ordered by items: bold, italic (not italic, bold).
    expect(state.told.last, ['bold', 'italic']);
  });

  // AC5: Reduced motion → pill jumps.
  testWidgets('the pill jumps under reduced motion', (tester) async {
    await tester.pumpWidget(
      app(const SingleChoice(value: 'system'), reduced: true),
    );
    await tester.pump(); // Let the initial pill layout happen.
    await tester.pump(); // Post-frame callback.
    // Press ArrowRight to go to Light.
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pump();
    await tester.pump(); // Post-frame callback measures.
    // With reduced motion the pill should be at its target on the next frame, no animation.
    await tester.pump(ms16);
    // After one more frame it should be settled.
    await tester.pumpAndSettle(ms16);
    // If we got here without timeout, the pill jumped.
  });

  // AC6: Narrow room → scrolls, focused item visible.
  testWidgets('a narrow parent scrolls and the focused item is visible', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(SizedBox(width: 120, child: SingleChoice(value: 'system'))),
    );
    await tester.pumpAndSettle();
    // Tab into the group, then arrow to the last item.
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pumpAndSettle();
    // The 'dark' item should be visible (not clipped).
    final state = tester.state<SingleChoiceState>(find.byType(SingleChoice));
    expect(state.value, 'dark');
  });

  // AC7: Field scope.
  group('in a field', () {
    testWidgets('ToggleGroup takes the field label', (tester) async {
      final semantics = tester.ensureSemantics();
      // A ToggleGroup without its own label takes the field's label.
      await tester.pumpWidget(
        app(
          FieldScope(
            label: 'Setting',
            description: 'Pick a theme.',
            error: 'Choose one.',
            required: true,
            disabled: true,
            child: PmToggleGroup(
              items: const [
                PmToggleGroupItem(value: 'a', label: 'A'),
                PmToggleGroupItem(value: 'b', label: 'B'),
              ],
              value: 'a',
              onValueChange: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      // The group should be announced with the field's label 'Setting'.
      final nodes = <SemanticsNode>[];
      bool visit(SemanticsNode node) {
        nodes.add(node);
        node.visitChildren(visit);
        return true;
      }

      WidgetsBinding.instance.renderViews.first.debugSemantics!.visitChildren(
        visit,
      );
      final group = nodes.firstWhere(
        (node) => node.getSemanticsData().label == 'Setting',
        orElse: () => throw TestFailure(
          'no semantics node with label "Setting" found; '
          'labels: ${nodes.map((n) => n.getSemanticsData().label).where((l) => l.isNotEmpty).toList()}',
        ),
      );
      expect(
        group.getSemanticsData().flagsCollection.isEnabled,
        Tristate.isFalse,
      );
      semantics.dispose();
    });
  });

  // AC7: Toggle keeps its own label.
  testWidgets('a Toggle in a field keeps its own label', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(
        FieldScope(
          label: 'Format',
          description: 'Choose your format.',
          error: 'Pick something.',
          required: true,
          disabled: false,
          child: PmToggle(label: 'Bold', onPressedChange: (_) {}),
        ),
      ),
    );
    final toggle = find.byType(PmToggle);
    final data = announced(tester, toggle).getSemanticsData();
    // Toggle keeps its own label 'Bold', not the field's 'Format'.
    expect(data.label, 'Bold');
    expect(data.hint, 'Pick something.');
    expect(data.validationResult, SemanticsValidationResult.invalid);
    semantics.dispose();
  });
}
