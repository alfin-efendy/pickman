// What the cases of design/components/toggle.json cannot say.

import 'dart:ui';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';

const light = PmColors.light;
final control = find.byType(PmToggle);

/// Holds the value of a Toggle, as an application does.
class ToggleHolder extends StatefulWidget {
  const ToggleHolder({
    super.key,
    this.pressed = false,
    this.variant = PmToggleVariant.ghost,
  });

  final bool pressed;
  final PmToggleVariant variant;

  @override
  State<ToggleHolder> createState() => ToggleHolderState();
}

class ToggleHolderState extends State<ToggleHolder> {
  late bool pressed = widget.pressed;
  final told = <bool>[];

  @override
  Widget build(BuildContext context) => PmToggle(
    label: 'Bold',
    icon: PmIcon(PmIcons.pencil),
    pressed: pressed,
    variant: widget.variant,
    onPressedChange: (value) {
      told.add(value);
      setState(() => pressed = value);
    },
  );
}

void main() {
  ToggleHolderState holder(WidgetTester tester) =>
      tester.state(find.byType(ToggleHolder));

  testWidgets('it fills with the accent when pressed', (tester) async {
    await tester.pumpWidget(app(const PmToggle(label: 'Bold', pressed: true)));
    await tester.pumpAndSettle();
    final fill = fillOf(control);
    expect(fill, light.primaryFill);
  });

  testWidgets('it has no fill in the ghost variant when not pressed', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(const PmToggle(label: 'Bold', variant: PmToggleVariant.ghost)),
    );
    final fill = fillOf(control);
    expect(fill, isNull);
  });

  testWidgets('it has no fill in the outline variant when not pressed', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(const PmToggle(label: 'Bold', variant: PmToggleVariant.outline)),
    );
    final shapes = drawnBy(control);
    final fills = shapes.where((s) => s.width == null);
    // No fill, only lines.
    expect(fills, isEmpty);
  });

  testWidgets('it toggles on and off with presses', (tester) async {
    await tester.pumpWidget(app(const ToggleHolder()));
    await tester.tap(control);
    await tester.pumpAndSettle();
    expect(holder(tester).pressed, isTrue);
    expect(holder(tester).told, [true]);
    await tester.tap(control);
    await tester.pumpAndSettle();
    expect(holder(tester).pressed, isFalse);
    expect(holder(tester).told, [true, false]);
  });

  testWidgets('Tab reaches it and its focus line shows', (tester) async {
    await tester.pumpWidget(app(const ToggleHolder()));
    await tab(tester);
    expect(ringOf(control), isNotNull);
    expect(ringOf(control)!.color, light.ring);
  });

  testWidgets('disabled, it dims itself', (tester) async {
    await tester.pumpWidget(app(const PmToggle(label: 'Bold', disabled: true)));
    expect(
      tester.widget<Opacity>(find.byType(Opacity)).opacity,
      PmOpacity.base.disabled,
    );
  });

  testWidgets('a press shrinks to 0.97', (tester) async {
    await tester.pumpWidget(app(const ToggleHolder()));
    double scale() => tester
        .widget<Transform>(
          find.descendant(of: control, matching: find.byType(Transform)).last,
        )
        .transform
        .entry(0, 0);
    final finger = await tester.startGesture(tester.getCenter(control));
    await tester.pumpAndSettle();
    expect(scale(), closeTo(0.97, 0.001));
    await finger.up();
    await tester.pumpAndSettle();
    expect(scale(), 1);
  });

  group('in a field', () {
    testWidgets('it keeps its own label and takes the field semantics', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          FieldScope(
            label: 'Format',
            description: 'Make text bold.',
            error: 'Pick one.',
            required: true,
            disabled: true,
            child: const ToggleHolder(),
          ),
        ),
      );
      final data = announced(tester, control).getSemanticsData();
      expect(data.label, 'Bold');
      expect(data.hint, 'Pick one.');
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      semantics.dispose();
    });
  });
}
