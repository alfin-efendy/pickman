// What the cases of design/components/switch.json cannot say.

import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';

const light = PmColors.light;

/// The spring of the thumb after 50 and 100 ms, from design/vectors/springs.json.
const thumbAfter50 = 0.176933;
const thumbAfter100 = 0.491674;

final control = find.byType(PmSwitch);

/// Holds the value of a Switch, as an application does.
class Setting extends StatefulWidget {
  const Setting({super.key, this.checked = false, this.takes = true});

  final bool checked;

  /// Whether the application takes what the Switch says.
  final bool takes;

  @override
  State<Setting> createState() => SettingState();
}

class SettingState extends State<Setting> {
  late bool checked = widget.checked;

  /// Every value that the Switch has told.
  final told = <bool>[];

  @override
  Widget build(BuildContext context) => PmSwitch(
    label: 'Reduce motion',
    checked: checked,
    onCheckedChange: (value) {
      told.add(value);
      if (widget.takes) setState(() => checked = value);
    },
  );
}

void main() {
  SettingState setting(WidgetTester tester) =>
      tester.state(find.byType(Setting));

  /// How far the middle of the thumb is from the start of the track.
  double thumb(WidgetTester tester) {
    final shapes = <Rect>[];
    var origin = Offset.zero;
    final saved = <Offset>[];
    expect(
      control,
      paints..everything((method, arguments) {
        switch (method) {
          case #save || #saveLayer:
            saved.add(origin);
          case #restore:
            origin = saved.removeLast();
          case #translate:
            origin += Offset(arguments[0] as double, arguments[1] as double);
          case #drawRRect:
            shapes.add((arguments[0] as RRect).outerRect.shift(origin));
        }
        return true;
      }),
    );
    return shapes.last.center.dx - shapes.first.left;
  }

  testWidgets('it is a track of 48 by 28 with a thumb of 20', (tester) async {
    await tester.pumpWidget(app(const PmSwitch(label: 'Reduce motion')));
    expect(tester.getSize(control), const Size(48, 28));
    final [track, dot] = drawnBy(control);
    expect((track.color, dot.color), (light.outline, light.background));
    expect(dot.shape.outerRect.size, const Size(20, 20));
    expect(thumb(tester), 14);
  });

  testWidgets('it is filled with the accent when it is on', (tester) async {
    await tester.pumpWidget(
      app(const PmSwitch(label: 'Reduce motion', checked: true)),
    );
    final [track, line, dot] = drawnBy(control);
    expect(
      (track.color, line.color, line.width, dot.color),
      (light.primaryFill, light.primaryOutline, 1.0, light.primaryOn),
    );
    expect(thumb(tester), 34);
  });

  testWidgets('it keeps its size where the parent stretches it', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        const Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [PmSwitch(label: 'Reduce motion')],
        ),
      ),
    );
    expect(drawnBy(control).first.shape.width, 48);
  });

  testWidgets('its press area is 48 high', (tester) async {
    await tester.pumpWidget(app(const Setting()));
    final rect = tester.getRect(control);
    await tester.tapAt(rect.topCenter - const Offset(0, 9));
    await tester.tapAt(rect.bottomCenter + const Offset(0, 9));
    expect(setting(tester).told, [true, false]);
    await tester.tapAt(rect.topCenter - const Offset(0, 11));
    await tester.tapAt(rect.centerRight + const Offset(1, 0));
    expect(setting(tester).told, [true, false]);
  });

  testWidgets('its thumb goes on its spring, and the track fades in 200 ms', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Setting()));
    await tester.tap(control);
    await tester.pump();
    await tester.pump(ms50);
    expect(thumb(tester), closeTo(14 + 20 * thumbAfter50, 0.01));
    await tester.pump(ms50);
    expect(thumb(tester), closeTo(14 + 20 * thumbAfter100, 0.01));
    await tester.pump(ms80);
    expect(fillOf(control), isNot(light.primaryFill));
    await tester.pump(const Duration(milliseconds: 20));
    expect(fillOf(control), light.primaryFill);
    await tester.pumpAndSettle();
    expect(thumb(tester), 34);
  });

  testWidgets('its thumb is at its end at once under reduced motion', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Setting(), reduced: true));
    await tester.tap(control);
    await tester.pump();
    expect(thumb(tester), 34);
  });

  testWidgets('its thumb goes the other way where text runs to the left', (
    tester,
  ) async {
    Widget show({required bool checked}) => app(
      PmSwitch(label: 'Reduce motion', checked: checked),
      direction: TextDirection.rtl,
    );
    await tester.pumpWidget(show(checked: false));
    expect(thumb(tester), 34);
    await tester.pumpWidget(show(checked: true));
    await tester.pumpAndSettle();
    expect(thumb(tester), 14);
  });

  testWidgets('its thumb shrinks to 0.9 while it is pressed', (tester) async {
    await tester.pumpWidget(app(const Setting()));
    double scale() => tester
        .widget<Transform>(
          find.descendant(of: control, matching: find.byType(Transform)).last,
        )
        .transform
        .entry(0, 0);
    final finger = await tester.startGesture(tester.getCenter(control));
    await tester.pumpAndSettle();
    expect(scale(), 0.9);
    await finger.up();
    await tester.pumpAndSettle();
    expect(scale(), 1);
  });

  group('pressed twice within 50 ms', () {
    testWidgets(
      'it ends where the last press says, and its thumb turns round',
      (tester) async {
        await tester.pumpWidget(app(const Setting()));
        await tester.tap(control);
        await tester.pump();
        await tester.pump(ms16);
        await tester.pump(ms16);
        await tester.pump(ms16);
        final onItsWay = thumb(tester);
        expect(onItsWay, greaterThan(14));

        await tester.tap(control);
        expect(setting(tester).told, [true, false]);
        await tester.pump();
        // From where it was, and with its speed: it goes on a little before it turns.
        expect(thumb(tester), onItsWay);
        await tester.pump(ms16);
        expect(thumb(tester), greaterThan(onItsWay));
        await tester.pumpAndSettle();
        expect(thumb(tester), 14);
        expect(setting(tester).checked, isFalse);
      },
    );

    testWidgets('also when no frame comes between the two', (tester) async {
      await tester.pumpWidget(app(const Setting()));
      await tester.tap(control);
      await tester.tap(control);
      expect(setting(tester).told, [true, false]);
      await tester.pumpAndSettle();
      expect(setting(tester).checked, isFalse);
    });
  });

  testWidgets('it stays where it is when the application does not follow', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Setting(takes: false)));
    await tester.tap(control);
    await tester.pumpAndSettle();
    expect(thumb(tester), 14);
    await tester.tap(control);
    expect(setting(tester).told, [true, true]);
  });

  testWidgets('Tab reaches it, and its focus line stands around the track', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Setting()));
    await tab(tester);
    final (:shape, :color, :width) = ringOf(control)!;
    expect((color, width), (light.ring, 2));
    expect(shape.outerRect, const Rect.fromLTWH(-3, -3, 54, 34));
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    expect(setting(tester).told, [true]);
  });

  testWidgets('a press gives it the focus without the line', (tester) async {
    await tester.pumpWidget(app(const Setting()));
    await tester.tap(control);
    await tester.pump();
    expect(ringOf(control), isNull);
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    expect(setting(tester).told, [true, false]);
  });

  testWidgets('it is announced as a switch and not as a check box', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(const PmSwitch(label: 'Reduce motion', checked: true)),
    );
    expect(
      announced(tester, control),
      matchesSemantics(
        label: 'Reduce motion',
        hasToggledState: true,
        isToggled: true,
        hasCheckedState: false,
        hasEnabledState: true,
        isEnabled: true,
        isFocusable: true,
        hasTapAction: true,
        hasFocusAction: true,
      ),
    );
    semantics.dispose();
  });

  group('in a field', () {
    const text = 'Panels appear in place.';

    Widget inField({String? error, bool disabled = true}) => app(
      FieldScope(
        label: 'Motion',
        description: text,
        error: error,
        required: true,
        disabled: disabled,
        child: const Setting(),
      ),
    );

    testWidgets('it keeps its label and is announced with the rest', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(inField(error: 'Turn it on.'));
      final data = announced(tester, control).getSemanticsData();
      expect(data.label, 'Reduce motion');
      // The error takes the place of the description.
      expect(data.hint, 'Turn it on.');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);

      await tester.pumpWidget(inField());
      final without = announced(tester, control).getSemanticsData();
      expect(without.hint, text);
      expect(without.validationResult, SemanticsValidationResult.none);
      semantics.dispose();
    });

    testWidgets('it is disabled and does not dim itself', (tester) async {
      await tester.pumpWidget(inField());
      await tester.tap(control);
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      expect(setting(tester).told, isEmpty);
      expect(tester.widget<Opacity>(find.byType(Opacity)).opacity, 1);
    });

    testWidgets('an error does not change its look', (tester) async {
      await tester.pumpWidget(inField(disabled: false));
      final before = drawnBy(control);
      await tester.pumpWidget(inField(disabled: false, error: 'Turn it on.'));
      await tester.pumpAndSettle();
      expect(drawnBy(control), before);
    });
  });

  testWidgets('disabled, it dims itself', (tester) async {
    await tester.pumpWidget(
      app(const PmSwitch(label: 'Reduce motion', disabled: true)),
    );
    expect(
      tester.widget<Opacity>(find.byType(Opacity)).opacity,
      PmOpacity.base.disabled,
    );
  });
}
