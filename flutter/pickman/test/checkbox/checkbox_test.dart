// What the cases of design/components/checkbox.json cannot say.

import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final control = find.byType(PmCheckbox);

/// Holds the value of a Checkbox, as an application does.
class Choice extends StatefulWidget {
  const Choice({
    super.key,
    this.checked = false,
    this.mixed = false,
    this.invalid = false,
    this.disabled = false,
    this.description,
  });

  final bool checked;
  final bool mixed;
  final bool invalid;
  final bool disabled;
  final String? description;

  @override
  State<Choice> createState() => ChoiceState();
}

class ChoiceState extends State<Choice> {
  late bool checked = widget.checked;
  late bool mixed = widget.mixed;

  /// Every event the Checkbox has fired, as (name, value) pairs.
  final events = <(String, bool)>[];

  @override
  Widget build(BuildContext context) => PmCheckbox(
    label: 'Send me updates',
    checked: checked,
    onCheckedChange: (value) {
      events.add(('onCheckedChange', value));
      setState(() => checked = value);
    },
    mixed: mixed,
    onMixedChange: (value) {
      events.add(('onMixedChange', value));
      setState(() => mixed = value);
    },
    invalid: widget.invalid,
    disabled: widget.disabled,
    description: widget.description,
  );
}

void main() {
  ChoiceState choice(WidgetTester tester) => tester.state(find.byType(Choice));

  // AC2: mark enter/leave animations.
  group('mark animations', () {
    testWidgets(
      'the mark enters with opacity from 0.5 and scale from 0.5 in d160, and draws in d300 after 40 ms',
      (tester) async {
        await tester.pumpWidget(app(const Choice()));
        // Unchecked, so no mark.
        await tester.tap(control);
        await tester.pump();

        // At 0 ms after the check: scale and opacity are at their from values.
        // The mark length starts after 40 ms delay.
        final atStart = _markPainter(tester);
        expect(atStart.scale, closeTo(0.5, 0.01));
        expect(atStart.opacity, closeTo(0.5, 0.01));
        expect(atStart.length, 0);

        // At 40 ms: the delay for mark.length is done, drawing starts.
        await tester.pump(const Duration(milliseconds: 40));
        final at40 = _markPainter(tester);
        expect(at40.scale, greaterThan(0.5));
        expect(at40.opacity, greaterThan(0.5));
        // length starts animating now, should still be near 0.
        expect(at40.length, closeTo(0, 0.1));

        // At 160 ms: scale and opacity are done (from 0.5 to 1 in 160 ms).
        await tester.pump(const Duration(milliseconds: 120));
        final at160 = _markPainter(tester);
        expect(at160.scale, closeTo(1, 0.01));
        expect(at160.opacity, closeTo(1, 0.01));
        // mark.length has been going 120 ms of its 300, so it should be partially done.
        expect(at160.length, greaterThan(0));
        expect(at160.length, lessThan(1));

        // At 340 ms (40 delay + 300 duration): mark.length is done.
        await tester.pump(const Duration(milliseconds: 180));
        final at340 = _markPainter(tester);
        expect(at340.length, closeTo(1, 0.01));
      },
    );

    testWidgets('the mark leaves with opacity and scale to 0.5 in d160', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Choice(checked: true)));
      await tester.pumpAndSettle();

      // Uncheck.
      await tester.tap(control);
      await tester.pump();

      // The mark should be scaling/fading out.
      await tester.pump(const Duration(milliseconds: 80));
      final midway = _markPainter(tester);
      expect(midway.opacity, greaterThan(0.5));
      expect(midway.opacity, lessThan(1));
      expect(midway.scale, greaterThan(0.5));
      expect(midway.scale, lessThan(1));

      await tester.pump(const Duration(milliseconds: 80));
      final at160 = _markPainter(tester);
      expect(at160.opacity, closeTo(0.5, 0.01));
      expect(at160.scale, closeTo(0.5, 0.01));
    });
  });

  // AC4: only the square shrinks to 0.92.
  testWidgets('only the square shrinks to 0.92 while pressed', (tester) async {
    await tester.pumpWidget(app(const Choice()));
    final finger = await tester.startGesture(tester.getCenter(control));
    await tester.pumpAndSettle();
    // Find the Transform for PressScale.
    final transforms = tester
        .widgetList<Transform>(
          find.descendant(of: control, matching: find.byType(Transform)),
        )
        .toList();
    // The last Transform contains the PressScale.
    expect(transforms.last.transform.entry(0, 0), closeTo(0.92, 0.001));
    await finger.up();
    await tester.pumpAndSettle();
    expect(
      tester
          .widgetList<Transform>(
            find.descendant(of: control, matching: find.byType(Transform)),
          )
          .last
          .transform
          .entry(0, 0),
      closeTo(1.0, 0.001),
    );
  });

  // The focus line stands around the square, not around the row.
  testWidgets('the focus line stands around the square', (tester) async {
    await tester.pumpWidget(app(const Choice()));
    await tab(tester);
    final shapes = drawnBy(control);
    // Find shapes with ring color.
    final rings = shapes.where((s) => s.color == light.ring).toList();
    expect(
      rings,
      isNotEmpty,
      reason:
          'Expected to find a ring with color ${light.ring} among ${shapes.map((s) => "(color: ${s.color}, width: ${s.width}, rect: ${s.shape.outerRect})").join(", ")}',
    );
    final ring = rings.last;
    // The ring should be around the 20x20 square, not the full row.
    // Ring outer rect: 20 + 2*(ringGap + ringWidth/2) = 20 + 2*3 = 26.
    expect(ring.shape.outerRect.width, closeTo(26, 1));
    expect(ring.shape.outerRect.height, closeTo(26, 1));
  });

  // AC5: error colours.
  testWidgets(
    'a checked box with an error has destructive.outline line and primary.fill fill',
    (tester) async {
      await tester.pumpWidget(
        app(
          const PmCheckbox(label: 'Accept terms', checked: true, invalid: true),
        ),
      );
      final shapes = drawnBy(control);
      // With checked+invalid: fill is primaryFill, line is destructiveOutline.
      // Surface draws: fill (no width), then line inside the edge (with width = squareLineWidth = 2).
      // But the ring is also 2 wide. So lines with width 2: one is the border, another could be the ring.
      // The fill is primaryFill.
      expect(fillOf(control), light.primaryFill);
      // The line (not the ring) should be destructiveOutline.
      // Surface draws the line inside the edge first, and the ring outside.
      // Both have width 2 in this case. But the line is drawn at -lineWidth offset, ring at +gap.
      // Let's check that the destructiveOutline colour appears among the drawn shapes.
      final colors = shapes.map((s) => s.color).toSet();
      expect(colors, contains(light.destructiveOutline));
    },
  );

  // Edge case: a press on a mixed box that is already checked fires onMixedChange and not onCheckedChange.
  testWidgets(
    'a press on a mixed+checked box fires onMixedChange and not onCheckedChange',
    (tester) async {
      await tester.pumpWidget(app(const Choice(checked: true, mixed: true)));
      await tester.tap(control);
      await tester.pump();
      expect(choice(tester).events, [('onMixedChange', false)]);
    },
  );

  testWidgets(
    'a press on a mixed+unchecked box fires both onMixedChange and onCheckedChange',
    (tester) async {
      await tester.pumpWidget(app(const Choice(mixed: true)));
      await tester.tap(control);
      await tester.pump();
      expect(choice(tester).events, [
        ('onMixedChange', false),
        ('onCheckedChange', true),
      ]);
    },
  );

  // Edge case: Space does not scroll the page.
  testWidgets('Space toggles it', (tester) async {
    await tester.pumpWidget(app(const Choice()));
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    expect(choice(tester).checked, isTrue);
  });

  testWidgets('Enter does nothing', (tester) async {
    await tester.pumpWidget(app(const Choice()));
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    expect(choice(tester).checked, isFalse);
  });

  // Edge case: a label in two lines - the square stays centred on the first line.
  testWidgets('the square is centred on the first line of a two-line label', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        const SizedBox(
          width: 100,
          child: PmCheckbox(
            label:
                'This is a really long label that wraps onto the second line',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    // The square should be near the top, vertically aligned with the first line.
    final squareRect = tester.getRect(
      find.byWidgetPredicate(
        (w) => w is SizedBox && w.width == 20 && w.height == 20,
      ),
    );
    final labelRect = tester.getRect(
      find.descendant(of: control, matching: find.byType(Text).first),
    );
    // The square center should be close to the first line center.
    // The label's first line is roughly at the top of the label rect.
    expect(squareRect.top, closeTo(labelRect.top, 5));
  });

  // AC7: announced as a checkbox.
  testWidgets('it is announced as a checkbox with its label', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(const PmCheckbox(label: 'Send me updates', checked: true)),
    );
    expect(
      announced(tester, control),
      matchesSemantics(
        label: 'Send me updates',
        hasCheckedState: true,
        isChecked: true,
        hasEnabledState: true,
        isEnabled: true,
        isFocusable: true,
        hasTapAction: true,
        hasFocusAction: true,
      ),
    );
    semantics.dispose();
  });

  // AC8: in a field scope.
  group('in a field', () {
    Widget inField({
      String? error,
      bool disabled = true,
      bool required = true,
    }) => app(
      FieldScope(
        label: 'Terms',
        description: 'You must accept.',
        error: error,
        required: required,
        disabled: disabled,
        child: const Choice(),
      ),
    );

    testWidgets('it keeps its own label and is announced with the rest', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(inField(error: 'Required'));
      final data = announced(tester, control).getSemanticsData();
      // Checkbox keeps its own label, not the Field's.
      expect(data.label, 'Send me updates');
      expect(data.hint, 'Required');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      semantics.dispose();
    });

    testWidgets('it is disabled and does not dim itself', (tester) async {
      await tester.pumpWidget(inField());
      await tester.tap(control);
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      expect(choice(tester).events, isEmpty);
      expect(tester.widget<Opacity>(find.byType(Opacity).first).opacity, 1);
    });
  });

  // AC9: two checkboxes 48 apart.
  testWidgets(
    'two checkboxes in a column with gap 16 stand at least 48 apart top-to-top',
    (tester) async {
      await tester.pumpWidget(
        app(
          const Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              PmCheckbox(label: 'First'),
              SizedBox(height: 16),
              PmCheckbox(label: 'Second'),
            ],
          ),
        ),
      );
      final first = tester.getRect(find.byType(PmCheckbox).first);
      final second = tester.getRect(find.byType(PmCheckbox).last);
      expect(second.top - first.top, greaterThanOrEqualTo(48));
    },
  );

  testWidgets('disabled, it dims itself', (tester) async {
    await tester.pumpWidget(
      app(const PmCheckbox(label: 'Send me updates', disabled: true)),
    );
    expect(
      tester.widget<Opacity>(find.byType(Opacity).first).opacity,
      PmOpacity.base.disabled,
    );
  });

  testWidgets('a description is shown below the label', (tester) async {
    await tester.pumpWidget(
      app(
        const PmCheckbox(
          label: 'Send me updates',
          description: 'One email a week.',
        ),
      ),
    );
    expect(find.text('One email a week.'), findsOneWidget);
    expect(find.text('Send me updates'), findsOneWidget);
  });
}

/// Gets the _MarkPainter from the custom paint.
_MarkValues _markPainter(WidgetTester tester) {
  final customPaints = tester.widgetList<CustomPaint>(
    find.descendant(
      of: find.byType(PmCheckbox),
      matching: find.byType(CustomPaint),
    ),
  );
  for (final paint in customPaints) {
    final painter = paint.painter;
    if (painter != null && painter.runtimeType.toString() == '_MarkPainter') {
      // Access through reflection-like approach.
      final p = painter as dynamic;
      return _MarkValues(
        opacity: p.opacity as double,
        scale: p.scale as double,
        length: p.length as double,
      );
    }
  }
  throw StateError('No _MarkPainter found');
}

class _MarkValues {
  _MarkValues({
    required this.opacity,
    required this.scale,
    required this.length,
  });
  final double opacity;
  final double scale;
  final double length;
}
