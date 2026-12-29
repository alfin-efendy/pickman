// What the cases of design/components/checkbox.json cannot say.

import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/curve.dart';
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
    this.description,
  });

  final bool checked;
  final bool mixed;
  final String? description;

  @override
  State<Choice> createState() => ChoiceState();
}

class ChoiceState extends State<Choice> {
  late bool checked = widget.checked;
  late bool mixed = widget.mixed;

  /// Every event of the Checkbox, with its value.
  final events = <(String, bool)>[];

  void set({bool? checked, bool? mixed}) => setState(() {
    this.checked = checked ?? this.checked;
    this.mixed = mixed ?? this.mixed;
  });

  @override
  Widget build(BuildContext context) => PmCheckbox(
    label: 'Read files',
    description: widget.description,
    checked: checked,
    onCheckedChange: (value) {
      events.add(('checked', value));
      set(checked: value);
    },
    mixed: mixed,
    onMixedChange: (value) {
      events.add(('mixed', value));
      set(mixed: value);
    },
  );
}

/// What is drawn of the mark: how much of it can be seen, how large it is and how long its line is.
typedef Mark = ({Color color, double scale, double length, Rect bounds});

/// The mark as it is painted, or null when nothing of it is.
Mark? markOf(Finder checkbox) {
  Mark? mark;
  var scale = 1.0;
  expect(
    checkbox,
    paints..everything((method, arguments) {
      if (method == #scale) scale = arguments[0] as double;
      if (method == #drawPath) {
        final path = arguments[0] as Path;
        mark = (
          color: (arguments[1] as Paint).color,
          scale: scale,
          length: path.computeMetrics().fold(0, (sum, one) => sum + one.length),
          bounds: path.getBounds(),
        );
      }
      return true;
    }),
  );
  return mark;
}

void main() {
  ChoiceState choice(WidgetTester tester) => tester.state(find.byType(Choice));

  /// The curve `out`, which the vectors of design/ hold for every platform.
  double out(double share) => curveAt(PmMotion.base.curveOut, share);

  /// The place of the square: its line is the only rounded rectangle that is 2 wide at rest.
  Rect squareOf(WidgetTester tester) {
    final shape = drawnBy(control).firstWhere((one) => one.width == 2).shape;
    final texts = find.descendant(of: control, matching: find.byType(Text));
    expect(texts, findsWidgets);
    // Drawn in the coordinates of the square itself, so only its size is taken from there.
    final box = tester.getRect(
      find
          .descendant(
            of: control,
            matching: find.byWidgetPredicate(
              (one) => one is SizedBox && one.width == 20 && one.height == 20,
            ),
          )
          .first,
    );
    expect(shape.outerRect.size, const Size(18, 18));
    return box;
  }

  group('its mark', () {
    testWidgets('enters with its opacity and from a scale of 0.5, and draws '
        'itself after 40 ms', (tester) async {
      await tester.pumpWidget(app(const Choice()));
      expect(markOf(control), isNull);
      choice(tester).set(checked: true);
      await tester.pump();
      expect(markOf(control), isNull, reason: 'its opacity begins at 0');

      Future<void> look(
        int after, {
        required int at,
        required double whole,
      }) async {
        await tester.pump(Duration(milliseconds: after));
        final mark = markOf(control)!;
        final entered = out((at / 160).clamp(0, 1));
        final drawn = out(((at - 40) / 300).clamp(0, 1));
        expect(mark.color.a, closeTo(entered, 0.005), reason: 'at $at ms');
        expect(mark.scale, closeTo(0.5 + 0.5 * entered, 0.001));
        expect(mark.length, closeTo(whole * drawn, 0.01));
      }

      // The two lines of the check: from 2.5, 6.5 over 5, 9 to 9.5, 3.5.
      const whole = 3.5355 + 7.1063;
      await tester.pump(const Duration(milliseconds: 40));
      expect(markOf(control), isNull, reason: 'its line begins only now');
      await look(40, at: 80, whole: whole);
      await look(80, at: 160, whole: whole);
      await look(180, at: 340, whole: whole);
      expect(markOf(control)!.color.withValues(alpha: 1), light.primaryOn);
      await tester.pump(ms16);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('leaves with its opacity and back to a scale of 0.5', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Choice(checked: true)));
      final whole = markOf(control)!;
      expect(whole.scale, 1);
      expect(whole.color, light.primaryOn);
      choice(tester).set(checked: false);
      await tester.pump();
      for (final at in [40, 80, 120]) {
        await tester.pump(const Duration(milliseconds: 40));
        final mark = markOf(control)!;
        final gone = out(at / 160);
        expect(mark.color.a, closeTo(1 - gone, 0.005));
        expect(mark.scale, closeTo(1 - 0.5 * gone, 0.001));
        expect(mark.length, whole.length, reason: 'it leaves as a whole');
      }
      await tester.pump(const Duration(milliseconds: 40));
      expect(markOf(control), isNull);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('turns round when it is checked again while it leaves', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Choice(checked: true)));
      choice(tester).set(checked: false);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 40));
      final leaving = markOf(control)!;
      choice(tester).set(checked: true);
      await tester.pump();
      final back = markOf(control)!;
      expect(back.color.a, closeTo(leaving.color.a, 0.001));
      expect(back.scale, closeTo(leaving.scale, 0.001));
      await tester.pumpAndSettle();
      expect(markOf(control)!.color.a, 1);
    });

    testWidgets('keeps only its opacity in motion under reduced motion', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Choice(), reduced: true));
      choice(tester).set(checked: true);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 40));
      final mark = markOf(control)!;
      expect(mark.scale, 1);
      expect(mark.length, closeTo(3.5355 + 7.1063, 0.01));
      expect(mark.color.a, closeTo(out(0.25), 0.005));
    });

    testWidgets('is a line 8 long while it is mixed, also when it is checked', (
      tester,
    ) async {
      for (final checked in [false, true]) {
        await tester.pumpWidget(
          app(Choice(key: ValueKey(checked), checked: checked, mixed: true)),
        );
        final mark = markOf(control)!;
        expect(mark.length, 8);
        expect(mark.bounds.height, 0);
        expect(mark.color, light.primaryOn);
      }
    });
  });

  testWidgets('its square is 20 by 20, also without a visible label', (
    tester,
  ) async {
    for (final labelHidden in [false, true]) {
      await tester.pumpWidget(
        app(PmCheckbox(label: 'Read files', labelHidden: labelHidden)),
      );
      // A line of 2 lies inside the edge, so its middle is 18 by 18.
      final line = drawnBy(control).singleWhere((one) => one.width == 2);
      expect(line.shape.outerRect.size, const Size(18, 18));
    }
  });

  testWidgets('while it is pressed only the square shrinks, to 0.92', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Choice()));
    final label = tester.getRect(find.text('Read files'));
    final square = squareOf(tester);
    final finger = await tester.startGesture(label.center);
    await tester.pumpAndSettle();
    expect(squareOf(tester).width, closeTo(20 * 0.92, 0.001));
    expect(
      squareOf(tester).center,
      within(distance: 0.001, from: square.center),
    );
    expect(tester.getRect(find.text('Read files')), label);
    await finger.up();
    await tester.pumpAndSettle();
    expect(squareOf(tester), square);
  });

  testWidgets('the focus line stands around the square and not the row', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Choice()));
    await tab(tester);
    final square = squareOf(tester);
    final shown = await shownBy(tester);
    expect(shown.at(square.centerLeft - const Offset(3, 0)), light.ring);
    expect(shown.at(square.centerRight + const Offset(2.5, 0)), light.ring);
    expect(shown.at(square.topCenter - const Offset(0, 3)), light.ring);
    final row = tester.getRect(control);
    expect(shown.at(row.centerRight + const Offset(2.5, 0)), light.background);
  });

  testWidgets(
    'with an error its line is destructive.outline and its fill stays '
    'primary.fill',
    (tester) async {
      await tester.pumpWidget(
        app(const PmCheckbox(label: 'Terms', checked: true, invalid: true)),
      );
      expect(fillOf(control), light.primaryFill);
      expect(
        drawnBy(control).singleWhere((one) => one.width == 2).color,
        light.destructiveOutline,
      );
    },
  );

  group('its first line', () {
    /// How far the middle of the square is below that of the first line.
    double below(WidgetTester tester, double line) =>
        squareOf(tester).center.dy -
        (tester.getRect(find.byType(Text).first).top + line / 2);

    testWidgets('stands in the middle of the square when the label wraps', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(
          const SizedBox(
            width: 200,
            child: PmCheckbox(label: 'Read every file of this project'),
          ),
        ),
      );
      expect(tester.getSize(find.byType(Text)).height, greaterThan(20));
      expect(below(tester, 20), closeTo(0, 0.01));
    });

    testWidgets('and at a text size of 200%', (tester) async {
      await tester.pumpWidget(
        app(
          const MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(2)),
            child: PmCheckbox(label: 'Read', description: 'Only here.'),
          ),
        ),
      );
      expect(below(tester, 40), closeTo(0, 0.01));
    });

    testWidgets('and with a text that is smaller than the square', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(
          const MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(0.8)),
            child: PmCheckbox(label: 'Read', description: 'Only here.'),
          ),
        ),
      );
      expect(below(tester, 16), closeTo(0, 0.01));
    });
  });

  testWidgets('the label stands 12 beside the square, and the description 2 '
      'below it', (tester) async {
    await tester.pumpWidget(app(const Choice(description: 'Only here.')));
    final label = tester.getRect(find.text('Read files'));
    expect(label.left - squareOf(tester).right, 12);
    expect(tester.getRect(find.text('Only here.')).top - label.bottom, 2);
  });

  testWidgets('a row is 32 high, and two of them with 16 between stand 48 '
      'apart', (tester) async {
    await tester.pumpWidget(
      app(
        const Column(
          mainAxisSize: MainAxisSize.min,
          spacing: 16,
          children: [
            PmCheckbox(label: 'Read files'),
            PmCheckbox(label: 'Edit files', labelHidden: true),
          ],
        ),
      ),
    );
    final rows = [
      for (var at = 0; at < 2; at++) tester.getRect(control.at(at)),
    ];
    expect(rows.first.height, 32);
    expect(rows.last.top - rows.first.top, 48);
  });

  testWidgets('where a parent stretches it, a press beside the row does '
      'nothing', (tester) async {
    await tester.pumpWidget(app(const SizedBox(width: 500, child: Choice())));
    await tester.tapAt(
      tester.getRect(control).centerRight - const Offset(9, 0),
    );
    expect(choice(tester).events, isEmpty);
  });

  testWidgets('a press on a mixed box that is checked fires one event', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Choice(checked: true, mixed: true)));
    await tester.tap(control);
    expect(choice(tester).events, [('mixed', false)]);
    await tester.pumpAndSettle();
  });

  testWidgets('Space does not scroll the page', (tester) async {
    final page = ScrollController();
    addTearDown(page.dispose);
    await tester.pumpWidget(
      app(
        SingleChildScrollView(
          controller: page,
          child: const Padding(
            padding: EdgeInsets.only(bottom: 2000),
            child: Choice(),
          ),
        ),
      ),
    );
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    await tester.pumpAndSettle();
    expect(choice(tester).checked, isTrue);
    expect(page.offset, 0);
  });

  testWidgets('it is announced as a check box with its description', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(const Choice(checked: true, description: 'Only here.')),
    );
    final data = announcedAs(tester, 'Read files');
    expect(data.flagsCollection.isChecked, CheckedState.isTrue);
    expect(data.flagsCollection.isInMutuallyExclusiveGroup, isFalse);
    expect(data.hint, 'Only here.');
    semantics.dispose();
  });

  group('in a field', () {
    testWidgets('it keeps its label, says the rest and shows the error', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const FieldScope(
            label: 'Terms',
            description: 'You must accept.',
            error: 'Accept them to go on.',
            required: true,
            disabled: true,
            child: Choice(description: 'Only here.'),
          ),
        ),
      );
      final data = announcedAs(tester, 'Read files');
      expect(data.hint, 'Only here. Accept them to go on.');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      // The Field dims all that stands in it, so the line has its whole colour.
      final square = squareOf(tester);
      expect(
        (await shownBy(tester)).at(square.centerLeft + const Offset(0.5, 0)),
        light.destructiveOutline,
      );
      await tester.tap(control);
      expect(choice(tester).events, isEmpty);
      semantics.dispose();
    });
  });

  testWidgets('disabled, its row is dimmed once as a whole', (tester) async {
    await tester.pumpWidget(
      app(const PmCheckbox(label: 'Read files', checked: true, disabled: true)),
    );
    final square = squareOf(tester);
    final text = tester.getRect(find.text('Read files'));
    final shown = await shownBy(tester);
    double share(Color shown, Color whole) =>
        (shown.r - light.background.r) / (whole.r - light.background.r);
    for (final (point, whole) in [
      (square.topCenter + const Offset(0, 4), light.primaryFill),
      (text.centerLeft + const Offset(5, 0), light.foreground),
    ]) {
      expect(
        share(shown.at(point), whole),
        closeTo(PmOpacity.base.disabled, 0.02),
      );
    }
  });
}
