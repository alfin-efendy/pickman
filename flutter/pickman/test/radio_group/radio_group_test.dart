// What the cases of design/components/radio-group.json cannot say.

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

/// The spring `glide` after 50 and 100 ms, from design/vectors/springs.json.
const glideAfter50 = 0.330975;
const glideAfter100 = 0.666646;

final control = find.byType(PmRadioGroup);

const speeds = [
  PmRadioGroupItem(value: 'quick', label: 'Quick'),
  PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
  PmRadioGroupItem(value: 'thorough', label: 'Thorough'),
];

/// Holds the value of a Radio Group, as an application does.
class Speed extends StatefulWidget {
  const Speed({super.key, this.value, this.items = speeds, this.focusNode});

  final String? value;
  final List<PmRadioGroupItem> items;
  final FocusNode? focusNode;

  @override
  State<Speed> createState() => SpeedState();
}

class SpeedState extends State<Speed> {
  late String? value = widget.value;
  final told = <String>[];

  void set(String? next) => setState(() => value = next);

  @override
  Widget build(BuildContext context) => PmRadioGroup(
    label: 'Speed',
    items: widget.items,
    value: value,
    focusNode: widget.focusNode,
    onValueChange: (next) {
      told.add(next);
      set(next);
    },
  );
}

void main() {
  SpeedState speed(WidgetTester tester) => tester.state(find.byType(Speed));

  /// Where the ring of each item stands, from its label: 12 before it and in the middle of its line.
  Rect ringOfItem(WidgetTester tester, String label, {double line = 20}) {
    final text = tester.getRect(find.text(label));
    return Rect.fromCenter(
      center: Offset(text.left - 12 - 10, text.top + line / 2),
      width: 20,
      height: 20,
    );
  }

  /// Where the dot is painted and how large, or null when it is not.
  Rect? dotOf(WidgetTester tester) {
    Rect? dot;
    expect(
      control,
      paints..everything((method, arguments) {
        if (method == #drawCircle) {
          dot = Rect.fromCircle(
            center: arguments[0] as Offset,
            radius: arguments[1] as double,
          );
          final color = (arguments[2] as Paint).color.toARGB32();
          expect(Color(color), light.primaryOutline);
        }
        return true;
      }),
    );
    return dot?.shift(tester.getTopLeft(control));
  }

  group('its dot', () {
    testWidgets('stands in the middle of the chosen ring from the first '
        'frame, 8 by 8', (tester) async {
      await tester.pumpWidget(app(const Speed(value: 'balanced')));
      expect(dotOf(tester)!.size, const Size(8, 8));
      expect(
        dotOf(tester)!.center,
        within(distance: 0.01, from: ringOfItem(tester, 'Balanced').center),
      );
      final middle = ringOfItem(tester, 'Balanced').center;
      expect((await shownBy(tester)).at(middle), light.primaryOutline);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('stands there also where a description makes the item higher '
        'and at 200%', (tester) async {
      for (final scale in [1.0, 2.0]) {
        await tester.pumpWidget(
          app(
            MediaQuery(
              data: MediaQueryData(textScaler: TextScaler.linear(scale)),
              child: const PmRadioGroup(
                label: 'Where',
                items: [
                  PmRadioGroupItem(
                    value: 'project',
                    label: 'This',
                    description: 'Only here.',
                  ),
                ],
                value: 'project',
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final ring = ringOfItem(tester, 'This', line: 20 * scale);
        expect(
          dotOf(tester)!.center,
          within(distance: 0.01, from: ring.center),
        );
      }
    });

    testWidgets('glides from ring to ring on its spring', (tester) async {
      await tester.pumpWidget(app(const Speed(value: 'quick')));
      final from = ringOfItem(tester, 'Quick').center;
      final to = ringOfItem(tester, 'Thorough').center;
      speed(tester).set('thorough');
      await tester.pump();
      for (final share in [glideAfter50, glideAfter100]) {
        await tester.pump(const Duration(milliseconds: 50));
        expect(
          dotOf(tester)!.center,
          within(distance: 0.01, from: Offset.lerp(from, to, share)!),
        );
        expect(dotOf(tester)!.width, 8);
      }
      await tester.pumpAndSettle();
      expect(dotOf(tester)!.center, within(distance: 0.01, from: to));
    });

    testWidgets('appears at its ring from a scale of 0.5 when nothing was '
        'chosen', (tester) async {
      await tester.pumpWidget(app(const Speed()));
      expect(dotOf(tester), isNull);
      speed(tester).set('thorough');
      await tester.pump();
      final ring = ringOfItem(tester, 'Thorough').center;
      for (final at in [0, 40, 80, 120, 160]) {
        final share = curveAt(PmMotion.base.curveOut, at / 160);
        final dot = dotOf(tester)!;
        expect(dot.center, within(distance: 0.01, from: ring));
        expect(dot.width, closeTo(8 * (0.5 + 0.5 * share), 0.01));
        await tester.pump(const Duration(milliseconds: 40));
      }
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('goes with its item into another order and does not glide', (
      tester,
    ) async {
      Widget group(List<PmRadioGroupItem> items) =>
          app(PmRadioGroup(label: 'Speed', items: items, value: 'balanced'));
      await tester.pumpWidget(group(speeds));
      await tester.pumpWidget(group([speeds[1], speeds[2], speeds[0]]));
      expect(
        dotOf(tester)!.center,
        within(distance: 0.01, from: ringOfItem(tester, 'Balanced').center),
      );
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('is at its ring in the next frame under reduced motion', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Speed(value: 'quick'), reduced: true));
      speed(tester).set('thorough');
      await tester.pump();
      expect(
        dotOf(tester)!.center,
        within(distance: 0.01, from: ringOfItem(tester, 'Thorough').center),
      );
    });
  });

  testWidgets('the focus stays with its item in another order, and when the '
      'application chooses another one', (tester) async {
    final semantics = tester.ensureSemantics();
    Widget group(List<PmRadioGroupItem> items, String value) =>
        app(PmRadioGroup(label: 'Speed', items: items, value: value));
    await tester.pumpWidget(group(speeds, 'balanced'));
    await tab(tester);
    expect(focusedLabel(tester), 'Balanced');
    final other = [speeds[1], speeds[2], speeds[0]];
    await tester.pumpWidget(group(other, 'balanced'));
    await tester.pump();
    expect(focusedLabel(tester), 'Balanced');
    await tester.pumpWidget(group(other, 'quick'));
    await tester.pumpAndSettle();
    expect(focusedLabel(tester), 'Balanced');
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    await tester.pump();
    expect(focusedLabel(tester), 'Thorough');
    semantics.dispose();
  });

  testWidgets('while an item is pressed only its ring shrinks, to 0.92', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Speed(value: 'balanced')));
    final label = tester.getRect(find.text('Quick'));
    final ring = ringOfItem(tester, 'Quick');
    final finger = await tester.startGesture(label.center);
    await tester.pumpAndSettle();
    final rings = find.descendant(
      of: control,
      matching: find.byWidgetPredicate(
        (one) => one is SizedBox && one.width == 20 && one.height == 20,
      ),
    );
    expect(tester.getSize(rings.first), const Size(20, 20));
    expect(tester.getRect(rings.first).width, closeTo(20 * 0.92, 0.001));
    expect(
      tester.getRect(rings.first).center,
      within(distance: 0.001, from: ring.center),
    );
    expect(tester.getRect(find.text('Quick')), label);
    expect(tester.getRect(rings.last).width, 20);
    await finger.up();
    await tester.pumpAndSettle();
  });

  testWidgets('the focus line stands around the ring and not the item', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Speed(value: 'quick')));
    await tab(tester);
    final ring = ringOfItem(tester, 'Quick');
    final shown = await shownBy(tester);
    expect(shown.at(ring.centerLeft - const Offset(3, 0)), light.ring);
    expect(shown.at(ring.centerRight + const Offset(2.5, 0)), light.ring);
    final label = tester.getRect(find.text('Quick'));
    expect(
      shown.at(label.centerRight + const Offset(2.5, 0)),
      light.background,
    );
  });

  testWidgets('with an error every ring has its line, the chosen one too', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: speeds,
          value: 'balanced',
          invalid: true,
        ),
      ),
    );
    final shown = await shownBy(tester);
    for (final label in ['Quick', 'Balanced', 'Thorough']) {
      final ring = ringOfItem(tester, label);
      expect(
        shown.at(ring.centerLeft + const Offset(1.2, 0)),
        light.destructiveOutline,
        reason: label,
      );
    }
    expect(
      shown.at(ringOfItem(tester, 'Balanced').center),
      light.primaryOutline,
    );
  });

  testWidgets('its items stand 48 apart from top to top, and the texts of one '
      '2 apart', (tester) async {
    await tester.pumpWidget(
      app(
        const PmRadioGroup(
          label: 'Speed',
          items: [
            PmRadioGroupItem(value: 'a', label: 'One'),
            PmRadioGroupItem(value: 'b', label: 'Two'),
            PmRadioGroupItem(value: 'c', label: 'Three', description: 'Four'),
          ],
        ),
      ),
    );
    Rect of(String text) => tester.getRect(find.text(text));
    expect(of('Two').top - of('One').top, 48);
    expect(of('Four').top - of('Three').bottom, 2);
    // Two items of 36, one of 20, 2 and 16 in its least height of 36, and two gaps of 12.
    expect(tester.getSize(control).height, 36 + 12 + 36 + 12 + 38);
  });

  group('the keys', () {
    testWidgets('Home and End go to the ends past what is disabled, and '
        'choose', (tester) async {
      await tester.pumpWidget(
        app(
          const Speed(
            value: 'b',
            items: [
              PmRadioGroupItem(value: 'a', label: 'One', disabled: true),
              PmRadioGroupItem(value: 'b', label: 'Two'),
              PmRadioGroupItem(value: 'c', label: 'Three'),
              PmRadioGroupItem(value: 'd', label: 'Four'),
              PmRadioGroupItem(value: 'e', label: 'Five', disabled: true),
            ],
          ),
        ),
      );
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.end);
      await tester.pump();
      expect(speed(tester).told, ['d']);
      await tester.sendKeyEvent(LogicalKeyboardKey.home);
      await tester.pump();
      expect(speed(tester).told, ['d', 'b']);
      await tester.pumpAndSettle();
    });

    testWidgets('Tab goes to the chosen item, and past the group with the next '
        'one', (tester) async {
      final semantics = tester.ensureSemantics();
      final behind = FocusNode();
      addTearDown(behind.dispose);
      await tester.pumpWidget(
        app(
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Speed(value: 'balanced'),
              PmButton(label: 'Behind', focusNode: behind),
            ],
          ),
        ),
      );
      await tab(tester);
      expect(
        announcedAs(tester, 'Balanced').flagsCollection.isFocused,
        Tristate.isTrue,
      );
      await tab(tester);
      expect(behind.hasPrimaryFocus, isTrue);
      expect(speed(tester).told, isEmpty);
      semantics.dispose();
    });
  });

  testWidgets('its focus node leads to the chosen item', (tester) async {
    final semantics = tester.ensureSemantics();
    final group = FocusNode();
    addTearDown(group.dispose);
    await tester.pumpWidget(app(Speed(value: 'balanced', focusNode: group)));
    group.requestFocus();
    await tester.pump();
    expect(group.hasFocus, isTrue);
    expect(
      announcedAs(tester, 'Balanced').flagsCollection.isFocused,
      Tristate.isTrue,
    );
    expect(speed(tester).told, isEmpty);
    semantics.dispose();
  });

  group('what a screen reader gets', () {
    testWidgets('an item is one of a group, with its description', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const Speed(
            value: 'a',
            items: [
              PmRadioGroupItem(value: 'a', label: 'One', description: 'First.'),
              PmRadioGroupItem(value: 'b', label: 'Two'),
            ],
          ),
        ),
      );
      final one = announcedAs(tester, 'One');
      expect(one.flagsCollection.isChecked, CheckedState.isTrue);
      expect(one.flagsCollection.isInMutuallyExclusiveGroup, isTrue);
      expect(one.hint, 'First.');
      expect(
        announcedAs(tester, 'Two').flagsCollection.isChecked,
        CheckedState.isFalse,
      );
      semantics.dispose();
    });

    testWidgets('in a field it takes the label, says the rest and shows the '
        'error', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const FieldScope(
            label: 'Thinking',
            description: 'How long it takes.',
            error: 'Choose one.',
            required: true,
            disabled: true,
            child: PmRadioGroup(items: speeds, value: 'quick'),
          ),
        ),
      );
      final data = announcedAs(tester, 'Thinking');
      expect(data.role, SemanticsRole.radioGroup);
      expect(data.hint, 'Choose one.');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      // The Field dims all that stands in it, so the lines have their whole colour.
      final shown = await shownBy(tester);
      for (final label in ['Quick', 'Thorough']) {
        expect(
          shown.at(ringOfItem(tester, label).centerLeft + const Offset(1.2, 0)),
          light.destructiveOutline,
        );
      }
      semantics.dispose();
    });

    testWidgets('without any name one line is reported', (tester) async {
      final reports = await reportsOf(() async {
        await tester.pumpWidget(app(const PmRadioGroup(items: speeds)));
        await tester.pump();
      });
      expect(reports, [
        'pickman: PmRadioGroup of "quick", "balanced", "thorough": '
            'it has no label, no Label names it, and no Field is around it.',
      ]);
    });

    testWidgets(
      'a value that no item has is reported, and two items with one',
      (tester) async {
        final semantics = tester.ensureSemantics();
        final reports = await reportsOf(
          () => tester.pumpWidget(
            app(
              const PmRadioGroup(
                label: 'Speed',
                value: 'warp',
                items: [
                  PmRadioGroupItem(value: 'a', label: 'One'),
                  PmRadioGroupItem(value: 'a', label: 'Two'),
                ],
              ),
            ),
          ),
        );
        expect(reports, [
          'pickman: PmRadioGroup "Speed", value "a": '
              'two entries have it. The first counts.',
          'pickman: PmRadioGroup "Speed", value "warp": no entry has it.',
        ]);
        semantics.dispose();
      },
    );
  });

  group('disabled', () {
    double share(Color shown, Color whole) =>
        (shown.r - light.background.r) / (whole.r - light.background.r);

    testWidgets('a group is dimmed once', (tester) async {
      await tester.pumpWidget(
        app(
          const PmRadioGroup(
            label: 'Speed',
            items: [
              PmRadioGroupItem(value: 'quick', label: 'Quick', disabled: true),
            ],
            value: 'quick',
            disabled: true,
          ),
        ),
      );
      final shown = await shownBy(tester);
      final ring = ringOfItem(tester, 'Quick');
      final text = tester.getRect(find.text('Quick'));
      for (final (point, whole) in [
        (ring.center, light.primaryOutline),
        (text.centerLeft + const Offset(5, 0), light.foreground),
      ]) {
        expect(
          share(shown.at(point), whole),
          closeTo(PmOpacity.base.disabled, 0.02),
        );
      }
    });

    testWidgets('an item is dimmed as a whole, with its dot, and the others '
        'are not', (tester) async {
      await tester.pumpWidget(
        app(
          const PmRadioGroup(
            label: 'Speed',
            items: [
              PmRadioGroupItem(value: 'quick', label: 'Quick', disabled: true),
              PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
            ],
            value: 'quick',
          ),
        ),
      );
      final shown = await shownBy(tester);
      final ring = ringOfItem(tester, 'Quick');
      final text = tester.getRect(find.text('Quick'));
      for (final (point, whole) in [
        (ring.center, light.primaryOutline),
        (ring.centerLeft + const Offset(1.2, 0), light.primaryOutline),
        (text.centerLeft + const Offset(5, 0), light.foreground),
      ]) {
        expect(
          share(shown.at(point), whole),
          closeTo(PmOpacity.base.disabled, 0.02),
        );
      }
      final other = tester.getRect(find.text('Balanced'));
      expect(shown.at(other.centerLeft + const Offset(5, 0)), light.foreground);
    });
  });
}
