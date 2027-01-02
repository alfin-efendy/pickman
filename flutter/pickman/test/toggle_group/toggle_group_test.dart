// What the cases of design/components/toggle-group.json cannot say.

import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/shared/press.dart';

import '../shared/stage.dart';

const light = PmColors.light;

/// The spring `pill` after 100 ms, from design/vectors/springs.json.
const pillAfter100 = 0.406783;

final control = find.byType(PmToggleGroup);

const themes = [
  PmToggleGroupItem(value: 'system', label: 'System'),
  PmToggleGroupItem(value: 'light', label: 'Light'),
  PmToggleGroupItem(value: 'dark', label: 'Dark'),
];

const formats = [
  PmToggleGroupItem(value: 'bold', label: 'Bold'),
  PmToggleGroupItem(value: 'italic', label: 'Italic'),
  PmToggleGroupItem(value: 'underline', label: 'Underline'),
];

/// Holds the value of a Toggle Group, as an application does.
class Single extends StatefulWidget {
  const Single({
    super.key,
    this.value,
    this.items = themes,
    this.stretch = false,
    this.focusNode,
  });

  final String? value;
  final List<PmToggleGroupItem> items;
  final bool stretch;
  final FocusNode? focusNode;

  @override
  State<Single> createState() => SingleState();
}

class SingleState extends State<Single> {
  late String? value = widget.value;
  final told = <String>[];

  void set(String? next) => setState(() => value = next);

  @override
  Widget build(BuildContext context) => PmToggleGroup(
    label: 'Theme',
    items: widget.items,
    value: value,
    stretch: widget.stretch,
    focusNode: widget.focusNode,
    onValueChange: (next) {
      told.add(next);
      set(next);
    },
  );
}

class Several extends StatefulWidget {
  const Several({super.key, this.value = const [], this.items = formats});

  final List<String> value;
  final List<PmToggleGroupItem> items;

  @override
  State<Several> createState() => SeveralState();
}

class SeveralState extends State<Several> {
  late List<String> value = widget.value;
  final told = <List<String>>[];

  @override
  Widget build(BuildContext context) => PmToggleGroup.multiple(
    label: 'Format',
    items: widget.items,
    value: value,
    onValueChange: (next) {
      told.add(next);
      setState(() => value = next);
    },
  );
}

void main() {
  SingleState single(WidgetTester tester) => tester.state(find.byType(Single));
  SeveralState several(WidgetTester tester) =>
      tester.state(find.byType(Several));

  /// The place of an item: that of its text, with the padding of 14 and the height of 40.
  Rect itemOf(WidgetTester tester, String label) {
    final text = tester.getRect(find.text(label).first);
    return Rect.fromLTRB(
      text.left - 14,
      text.center.dy - 20,
      text.right + 14,
      text.center.dy + 20,
    );
  }

  /// A point above the text of an item, where only the pill or the list can be seen.
  Offset besideTextOf(WidgetTester tester, String label) =>
      itemOf(tester, label).topCenter + const Offset(0, 5);

  group('one choice', () {
    testWidgets('its pill stands at the chosen item from the first frame', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Single(value: 'light')));
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Light')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'System')), light.card);
      expect(
        shown.within(tester.getRect(find.text('Light').first)),
        contains(light.primaryOn),
      );
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('the pill travels on its spring, and the text changes its '
        'colour at its edge', (tester) async {
      await tester.pumpWidget(app(const Single(value: 'system')));
      await tester.pumpAndSettle();
      final from = itemOf(tester, 'System');
      final to = itemOf(tester, 'Dark');

      /// What of the row is in the pill at a share of its way, and what is not.
      Future<void> look(double share) async {
        final left = from.left + (to.left - from.left) * share;
        final width = from.width + (to.width - from.width) * share;
        final shown = await shownBy(tester);
        for (final label in ['System', 'Light', 'Dark']) {
          final text = tester.getRect(find.text(label).first);
          for (var x = text.left.ceil() + 1; x < text.right - 1; x++) {
            // An edge lies between two points, and its line is 1 wide.
            final fromLeft = x - left;
            final fromRight = x + 1 - (left + width);
            if (fromLeft.abs() < 2 || fromRight.abs() < 2) continue;
            final isInside = fromLeft > 0 && fromRight < 0;
            // Between two letters it is the colour of what they stand on.
            expect(
              shown.at(Offset(x.toDouble(), text.center.dy)),
              isInside
                  ? anyOf(light.primaryOn, light.primaryFill)
                  : anyOf(light.mutedForeground, light.card),
              reason: '$label at $x, the pill is at $left and $width wide',
            );
          }
        }
        for (final x in [left + width / 2, left - 3, left + width + 3]) {
          if (x < from.left || x > to.right) continue;
          expect(
            shown.at(Offset(x, from.top + 5)),
            x == left + width / 2 ? light.primaryFill : light.card,
          );
        }
      }

      single(tester).set('dark');
      await tester.pump();
      await look(0);
      await tester.pump(const Duration(milliseconds: 100));
      await look(pillAfter100);
      // One word shows both colours then, because the edge of the pill stands in it.
      final word = (await shownBy(tester))
          .within(tester.getRect(find.text('Light').first));
      expect(word, containsAll([light.primaryOn, light.mutedForeground]));
      await tester.pump(const Duration(milliseconds: 500));
      await look(0.995919);
    });

    testWidgets('the first pill fades in at its item and does not glide', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Single()));
      final none = await shownBy(tester);
      expect(none.at(besideTextOf(tester, 'Dark')), light.card);

      single(tester).set('dark');
      await tester.pump();
      for (final ms in [20, 20, 40]) {
        await tester.pump(Duration(milliseconds: ms));
        final shown = await shownBy(tester);
        final there = shown.at(besideTextOf(tester, 'Dark'));
        expect(there, isNot(light.card));
        expect(there, isNot(light.primaryFill));
        expect(shown.at(besideTextOf(tester, 'System')), light.card);
        expect(shown.at(besideTextOf(tester, 'Light')), light.card);
      }
      await tester.pump(const Duration(milliseconds: 80));
      final end = await shownBy(tester);
      expect(end.at(besideTextOf(tester, 'Dark')), light.primaryFill);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('under reduced motion the pill is there in the next frame', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(const Single(value: 'system'), reduced: true),
      );
      await tester.pumpAndSettle();
      single(tester).set('dark');
      await tester.pump();
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Dark')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'System')), light.card);
    });

    testWidgets('the pill stays with its item when the window changes', (
      tester,
    ) async {
      sizeWindow(tester, const Size(700, 300));
      const group = Single(value: 'dark', stretch: true);
      await tester.pumpWidget(app(group));
      await tester.pumpAndSettle();
      sizeWindow(tester, const Size(400, 300));
      await tester.pump();
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Dark')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'Light')), light.card);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('two items with one value: the first one counts', (
      tester,
    ) async {
      late List<String> reports;
      reports = await reportsOf(
        () => tester.pumpWidget(
          app(
            const Single(
              value: 'light',
              items: [
                ...themes,
                PmToggleGroupItem(value: 'light', label: 'Again'),
              ],
            ),
          ),
        ),
      );
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Light')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'Again')), light.card);
      expect(reports, [
        'pickman: PmToggleGroup "Theme", value "light": '
            'two entries have it. The first counts.',
      ]);
    });

    testWidgets('it reports a value that no item has, and an icon that is '
        'missing', (tester) async {
      final reports = await reportsOf(
        () => tester.pumpWidget(
          app(
            const Single(
              value: 'sepia',
              items: [
                PmToggleGroupItem(
                  value: 'light',
                  label: 'Light',
                  labelHidden: true,
                ),
              ],
            ),
          ),
        ),
      );
      expect(reports, [
        'pickman: PmToggleGroup "Theme", value "sepia": no entry has it.',
        'pickman: PmToggleGroup "Theme", item "Light": '
            'labelHidden is true and there is no icon.',
      ]);
    });
  });

  group('an icon of the application', () {
    PmToggleGroupItem item(String value, Widget icon) =>
        PmToggleGroupItem(value: value, label: value, icon: icon);

    for (final multiple in [false, true]) {
      final form = multiple ? 'with several choices' : 'with one choice';

      Widget group(List<PmToggleGroupItem> items) => app(
        multiple
            ? Several(value: [items.first.value], items: items)
            : Single(value: items.first.value, items: items),
      );

      testWidgets('may have a GlobalKey, $form', (tester) async {
        final key = GlobalKey();
        await tester.pumpWidget(
          group([item('one', BoxIcon(key: key)), item('two', const BoxIcon())]),
        );
        expect(tester.takeException(), isNull);
        final shown = await shownBy(tester);
        expect(
          shown.at(tester.getRect(find.byKey(key)).center),
          light.primaryOn,
        );
        expect(
          shown.at(tester.getRect(find.byType(BoxIcon).last).center),
          light.mutedForeground,
        );
      });

      for (final isAlone in [false, true]) {
        testWidgets('with a state of its own is mounted once, keeps its own '
            'colours and is drawn as it is now, $form'
            '${isAlone ? ', also when it is painted alone' : ''}', (
          tester,
        ) async {
          LampIcon.mounted = 0;
          await tester.pumpWidget(
            group([item('one', LampIcon(isAlone: isAlone))]),
          );
          await tester.pumpAndSettle();
          expect(LampIcon.mounted, 1);
          final lamp = find.byType(LampIcon);
          final middle = tester.getRect(lamp).center;
          expect((await shownBy(tester)).at(middle), LampIcon.off);
          tester.state<LampIconState>(lamp).toggle();
          await tester.pump();
          expect((await shownBy(tester)).at(middle), LampIcon.on);
          expect(tester.hasRunningAnimations, isFalse);
        });
      }
    }

    testWidgets('that fades by itself fades in the pill too', (tester) async {
      final fade = AnimationController(vsync: tester, value: 1);
      addTearDown(fade.dispose);
      await tester.pumpWidget(
        app(
          Single(
            value: 'one',
            items: [
              item(
                'one',
                FadeTransition(opacity: fade, child: const BoxIcon()),
              ),
            ],
          ),
        ),
      );
      final middle = tester.getRect(find.byType(BoxIcon)).center;
      expect((await shownBy(tester)).at(middle), light.primaryOn);
      fade.value = 0;
      await tester.pump();
      expect((await shownBy(tester)).at(middle), light.primaryFill);
      fade.value = 0.5;
      await tester.pump();
      final half = (await shownBy(tester)).at(middle);
      expect(half, isNot(light.primaryOn));
      expect(half, isNot(light.primaryFill));
    });

    // A letter is drawn as a box in a test, as every glyph is.
    for (final MapEntry(key: name, value: icon) in <String, Widget>{
      'a drawing': const BoxIcon(),
      'a glyph': const Icon(IconData(0x41), size: 16),
      'a text': const Text('X'),
      'an icon of the kit': const PmIcon(PmIcons.eye),
    }.entries) {
      testWidgets('that is $name changes its colour at the edge of the pill '
          'while it passes', (tester) async {
        const values = ['one', 'two', 'three'];
        await tester.pumpWidget(
          app(
            Single(
              value: 'one',
              items: [
                for (final value in values)
                  item(value, KeyedSubtree(key: ValueKey(value), child: icon)),
              ],
            ),
          ),
        );
        await tester.pumpAndSettle();
        Rect iconOf(String value) =>
            tester.getRect(find.byKey(ValueKey(value)).first);
        // The fill of the pill can be seen above the icons.
        final above = tester.getRect(control).top + 8;
        single(tester).set('three');
        await tester.pump();
        final seen = <bool>{};
        for (var frame = 0; frame < 12; frame++) {
          await tester.pump(ms16);
          final shown = await shownBy(tester);
          for (final value in values) {
            final place = iconOf(value);
            final colors = shown.within(place);
            final sides = <bool>{};
            for (var x = place.left.ceil() + 1.0; x < place.right - 2; x++) {
              // Not at the round ends of the pill, nor on its line.
              final around = {
                for (final by in [-10, 0, 10])
                  shown.at(Offset(x + by, above)) == light.primaryFill,
              };
              if (around.length > 1) {
                sides.addAll(around);
                continue;
              }
              final isInside = around.single;
              sides.add(isInside);
              // The edge of a thin line may have any colour between the two that it lies on.
              if (icon is PmIcon) continue;
              for (var y = place.top.ceil() + 0.0; y < place.bottom - 1; y++) {
                final color = shown.at(Offset(x, y));
                expect(
                  color,
                  isNot(isInside ? light.mutedForeground : light.primaryOn),
                  reason: '$value at $x, $y in frame $frame',
                );
              }
            }
            if (sides.length > 1) continue;
            seen.add(sides.single);
            expect(
              colors,
              contains(sides.single ? light.primaryOn : light.mutedForeground),
              reason: '$value in frame $frame',
            );
          }
        }
        expect(seen, {true, false});
        await tester.pumpAndSettle();
        final end = await shownBy(tester);
        expect(end.within(iconOf('three')), contains(light.primaryOn));
        expect(end.within(iconOf('one')), contains(light.mutedForeground));
      });
    }
  });

  group('several choices', () {
    testWidgets('each chosen item has a pill of its own, which fades in and '
        'out where it stands', (tester) async {
      await tester.pumpWidget(app(const Several(value: ['bold'])));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Underline').first);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 80));
      var shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Bold')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'Italic')), light.card);
      final half = shown.at(besideTextOf(tester, 'Underline'));
      expect(half, isNot(light.card));
      expect(half, isNot(light.primaryFill));
      await tester.pump(const Duration(milliseconds: 80));
      shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Underline')), light.primaryFill);
      expect(
        shown.within(tester.getRect(find.text('Underline').first)),
        contains(light.primaryOn),
      );

      await tester.tap(find.text('Bold').first);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 80));
      shown = await shownBy(tester);
      final leaving = shown.at(besideTextOf(tester, 'Bold'));
      expect(leaving, isNot(light.card));
      expect(leaving, isNot(light.primaryFill));
      await tester.pump(const Duration(milliseconds: 80));
      shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Bold')), light.card);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('its value is in the order of the items', (tester) async {
      await tester.pumpWidget(app(const Several()));
      for (final label in ['Underline', 'Bold', 'Italic', 'Underline']) {
        await tester.tap(find.text(label).first);
        await tester.pump();
      }
      expect(several(tester).told, [
        ['underline'],
        ['bold', 'underline'],
        ['bold', 'italic', 'underline'],
        ['bold', 'italic'],
      ]);
    });

    testWidgets('of two items with one value the first one is chosen, and the '
        'value holds it once', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const Several(
            value: ['a'],
            items: [
              PmToggleGroupItem(value: 'a', label: 'First'),
              PmToggleGroupItem(value: 'a', label: 'Again'),
              PmToggleGroupItem(value: 'b', label: 'Other'),
            ],
          ),
        ),
      );
      Tristate chosen(String label) =>
          announcedAs(tester, label).flagsCollection.isSelected;
      expect(chosen('First'), Tristate.isTrue);
      expect(chosen('Again'), Tristate.isFalse);
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'First')), light.primaryFill);
      expect(shown.at(besideTextOf(tester, 'Again')), light.card);
      await tester.tap(find.text('Other').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('First').first);
      await tester.pumpAndSettle();
      expect(several(tester).told, [
        ['a', 'b'],
        ['b'],
      ]);
      semantics.dispose();
    });

    testWidgets('what stands in the pill is marked for each item, and says '
        'nothing', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const Several(value: ['bold'])));
      for (final PmToggleGroupItem(:value, :label) in formats) {
        final part = find.byWidgetPredicate(
          (widget) => widget is Part && widget.name == 'chosenText/$value',
        );
        expect(part, findsOneWidget);
        expect(
          find.descendant(of: part, matching: find.text(label)),
          findsOneWidget,
        );
        expect(tester.getRect(part), itemOf(tester, label));
        expect(allAnnouncedAs(tester, label), hasLength(1));
      }
      semantics.dispose();
    });

    testWidgets('each item is a button that says whether it is pressed', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const Several(value: ['bold'])));
      for (final (label, isPressed) in [('Bold', true), ('Italic', false)]) {
        final SemanticsFlags(:isButton, :isSelected, :isToggled) = announcedAs(
          tester,
          label,
        ).flagsCollection;
        expect(isButton, isTrue);
        expect(isSelected, isPressed ? Tristate.isTrue : Tristate.isFalse);
        expect(isToggled, Tristate.none);
      }
      semantics.dispose();
    });

    testWidgets('Tab goes to the item that had the focus last, else to the '
        'first chosen one, else to the first', (tester) async {
      final semantics = tester.ensureSemantics();
      final before = FocusNode();
      addTearDown(before.dispose);
      Widget page(List<String> value) => app(
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmButton(label: 'Before', focusNode: before),
            Several(key: ValueKey(value.length), value: value),
          ],
        ),
      );
      await tester.pumpWidget(page(const []));
      before.requestFocus();
      await tester.pump();
      await tab(tester);
      expect(focusedLabel(tester), 'Bold');

      await tester.pumpWidget(page(const ['italic', 'underline']));
      before.requestFocus();
      await tester.pump();
      await tab(tester);
      expect(focusedLabel(tester), 'Italic');
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowLeft);
      await tester.pump();
      expect(focusedLabel(tester), 'Bold');
      before.requestFocus();
      await tester.pump();
      await tab(tester);
      expect(focusedLabel(tester), 'Bold');
      semantics.dispose();
    });

    testWidgets('Tab passes over a chosen item that is disabled, to the next '
        'chosen one', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const Several(
            value: ['italic', 'underline'],
            items: [
              PmToggleGroupItem(value: 'bold', label: 'Bold'),
              PmToggleGroupItem(
                value: 'italic',
                label: 'Italic',
                disabled: true,
              ),
              PmToggleGroupItem(value: 'underline', label: 'Underline'),
            ],
          ),
        ),
      );
      await tab(tester);
      expect(focusedLabel(tester), 'Underline');
      semantics.dispose();
    });
  });

  group('when the application changes the items', () {
    final [bold, italic, underline] = formats;
    Widget several(List<PmToggleGroupItem> items) => PmToggleGroup.multiple(
      label: 'Format',
      items: items,
      value: const ['italic'],
    );

    testWidgets('the focus stays with its item, and so does what Tab comes '
        'back to', (tester) async {
      final semantics = tester.ensureSemantics();
      final before = FocusNode();
      addTearDown(before.dispose);
      Future<void> show(List<PmToggleGroupItem> items) async {
        await tester.pumpWidget(
          app(
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                PmButton(label: 'Before', focusNode: before),
                several(items),
              ],
            ),
          ),
        );
        await tester.pump();
      }

      await show(formats);
      await tab(tester);
      await tab(tester);
      expect(focusedLabel(tester), 'Italic');
      await show([italic, underline, bold]);
      expect(focusedLabel(tester), 'Italic');
      const strike = PmToggleGroupItem(value: 'strike', label: 'Strike');
      await show([strike, ...formats]);
      expect(focusedLabel(tester), 'Italic');
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
      await tester.pump();
      expect(focusedLabel(tester), 'Underline');

      before.requestFocus();
      await tester.pump();
      await show([underline, bold, italic]);
      await tab(tester);
      expect(focusedLabel(tester), 'Underline');
      semantics.dispose();
    });

    testWidgets(
      'a disabled item passes focus to the next Tab stop without taking it from outside',
      (tester) async {
        final outside = FocusNode();
        final group = FocusNode();
        addTearDown(outside.dispose);
        addTearDown(group.dispose);
        Widget page(bool disabled) => app(
          Column(
            children: [
              PmButton(label: 'Before', focusNode: outside),
              PmToggleGroup.multiple(
                label: 'Format',
                focusNode: group,
                items: [
                  bold,
                  PmToggleGroupItem(
                    value: 'italic',
                    label: 'Italic',
                    disabled: disabled,
                  ),
                  underline,
                ],
                value: const ['italic', 'underline'],
              ),
            ],
          ),
        );
        await tester.pumpWidget(page(false));
        await tab(tester);
        await tab(tester);
        expect(focusedLabel(tester), 'Italic');
        await tester.pumpWidget(page(true));
        await tester.pumpAndSettle();
        expect(focusedLabel(tester), 'Underline');
        outside.requestFocus();
        await tester.pumpAndSettle();
        await tester.pumpWidget(page(false));
        await tester.pumpAndSettle();
        expect(outside.hasPrimaryFocus, isTrue);
        group.requestFocus();
        await tester.pumpAndSettle();
        expect(focusedLabel(tester), 'Underline');
      },
    );

    testWidgets('an item that goes with the focus gives it to the one that Tab '
        'reaches', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(several(formats)));
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.end);
      await tester.pump();
      expect(focusedLabel(tester), 'Underline');
      await tester.pumpWidget(app(several([bold, italic])));
      await tester.pump();
      expect(focusedLabel(tester), 'Italic');
      semantics.dispose();
    });

    testWidgets('the pill goes with its item and does not glide', (
      tester,
    ) async {
      Widget group(List<PmToggleGroupItem> items) =>
          app(PmToggleGroup(label: 'Theme', items: items, value: 'light'));
      await tester.pumpWidget(group(themes));
      await tester.pumpAndSettle();
      await tester.pumpWidget(group([themes[1], themes[2], themes[0]]));
      expect(
        (await shownBy(tester)).at(besideTextOf(tester, 'Light')),
        light.primaryFill,
      );
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('an icon keeps its state', (tester) async {
      Widget group(List<String> values) => app(
        PmToggleGroup(
          label: 'Lamps',
          items: [
            for (final value in values)
              PmToggleGroupItem(
                value: value,
                label: value,
                icon: value == 'lamp' ? const LampIcon() : const BoxIcon(),
              ),
          ],
          value: 'lamp',
        ),
      );
      await tester.pumpWidget(group(['lamp', 'box']));
      final lamp = find.byType(LampIcon);
      tester.state<LampIconState>(lamp.first).toggle();
      await tester.pumpWidget(group(['box', 'lamp']));
      expect(
        (await shownBy(tester)).at(tester.getRect(lamp.first).center),
        LampIcon.on,
      );
    });
  });

  group('the focus', () {
    testWidgets('Tab skips a group whose items are all disabled', (
      tester,
    ) async {
      final behind = FocusNode();
      addTearDown(behind.dispose);
      await tester.pumpWidget(
        app(
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Single(
                items: [
                  PmToggleGroupItem(value: 'a', label: 'A', disabled: true),
                  PmToggleGroupItem(value: 'b', label: 'B', disabled: true),
                ],
              ),
              PmButton(label: 'Behind', focusNode: behind),
            ],
          ),
        ),
      );
      await tab(tester);
      expect(behind.hasPrimaryFocus, isTrue);
    });

    testWidgets('its line stands around the item, 2 outside of it, also where '
        'it leaves the list', (tester) async {
      await tester.pumpWidget(app(const Single(value: 'system')));
      await tester.pumpAndSettle();
      await tab(tester);
      final item = itemOf(tester, 'System');
      var shown = await shownBy(tester);
      expect(shown.at(item.centerLeft - const Offset(3, 0)), light.ring);
      expect(shown.at(item.centerRight + const Offset(2.5, 0)), light.ring);
      expect(shown.at(item.topCenter - const Offset(0, 3)), light.ring);
      expect(shown.at(item.bottomCenter + const Offset(0, 2.5)), light.ring);

      // A press takes it away and leaves the focus.
      await tester.tap(find.text('System').first);
      await tester.pump();
      shown = await shownBy(tester);
      expect(shown.at(item.topCenter - const Offset(0, 3)), light.background);
    });

    testWidgets('the focus node of the group leads to the chosen item, and '
        'has the focus with it', (tester) async {
      final semantics = tester.ensureSemantics();
      final group = FocusNode();
      addTearDown(group.dispose);
      await tester.pumpWidget(app(Single(value: 'light', focusNode: group)));
      group.requestFocus();
      await tester.pump();
      expect(group.hasFocus, isTrue);
      expect(
        announcedAs(tester, 'Light').flagsCollection.isFocused,
        Tristate.isTrue,
      );
      expect(single(tester).told, isEmpty);
      semantics.dispose();
    });

    testWidgets('an arrow key that is held down goes on', (tester) async {
      await tester.pumpWidget(app(const Single(value: 'system')));
      await tab(tester);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.arrowRight);
      await tester.pump();
      await tester.sendKeyRepeatEvent(LogicalKeyboardKey.arrowRight);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.arrowRight);
      expect(single(tester).told, ['light', 'dark']);
      await tester.pumpAndSettle();
    });
  });

  testWidgets('under the mouse an item has the colour foreground, and a '
      'finger changes nothing', (tester) async {
    await tester.pumpWidget(app(const Single(value: 'system')));
    await tester.pumpAndSettle();
    // Without the edge of the letters, where a mix of two colours may look like a third one.
    final text = tester.getRect(find.text('Light').first).deflate(5);
    await hoverOver(tester, text.center, kind: PointerDeviceKind.touch);
    await tester.pumpAndSettle();
    expect(
      (await shownBy(tester)).within(text),
      contains(light.mutedForeground),
    );
    await hoverOver(tester, text.center);
    await tester.pumpAndSettle();
    final shown = (await shownBy(tester)).within(text);
    expect(shown, contains(light.foreground));
    expect(shown, isNot(contains(light.mutedForeground)));
  });

  group('in a room that is too narrow', () {
    Widget narrow({String? value, List<PmToggleGroupItem> items = themes}) =>
        app(
          SizedBox(
            width: 140,
            child: Align(
              heightFactor: 1,
              child: Single(value: value, items: items),
            ),
          ),
        );

    testWidgets('the list scrolls to the item with the focus, whose line is '
        'whole', (tester) async {
      await tester.pumpWidget(narrow(value: 'system'));
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      expect(list.width, 140);
      expect(itemOf(tester, 'Dark').left, greaterThan(list.right));

      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.end);
      await tester.pumpAndSettle();
      final item = itemOf(tester, 'Dark');
      expect(item.left, greaterThanOrEqualTo(list.left));
      expect(item.right, closeTo(list.right - 2, 0.01));
      final shown = await shownBy(tester);
      expect(shown.at(item.centerLeft - const Offset(3, 0)), light.ring);
      expect(shown.at(item.centerRight + const Offset(2.5, 0)), light.ring);
      // What does not fit ends at the edge of the list.
      expect(shown.at(list.centerLeft - const Offset(4, 0)), light.background);

      await tester.sendKeyEvent(LogicalKeyboardKey.home);
      await tester.pumpAndSettle();
      expect(itemOf(tester, 'System').left, closeTo(list.left + 2, 0.01));
    });

    testWidgets('the chosen item is in view from the start', (tester) async {
      await tester.pumpWidget(narrow(value: 'dark'));
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      expect(itemOf(tester, 'Dark').right, closeTo(list.right - 2, 0.01));
    });

    testWidgets('it does the same from right to left', (tester) async {
      await tester.pumpWidget(
        app(
          const SizedBox(width: 140, child: Single(value: 'system')),
          direction: TextDirection.rtl,
        ),
      );
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      expect(itemOf(tester, 'System').right, closeTo(list.right - 2, 0.01));
      var shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'System')), light.primaryFill);
      single(tester).set('dark');
      await tester.pumpAndSettle();
      expect(itemOf(tester, 'Dark').left, closeTo(list.left + 2, 0.01));
      shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Dark')), light.primaryFill);
    });

    testWidgets('an item that the application chooses comes into view, and '
        'the next key goes on from the one with the focus', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(narrow(value: 'system'));
      await tab(tester);
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      single(tester).set('dark');
      await tester.pumpAndSettle();
      expect(itemOf(tester, 'Dark').right, closeTo(list.right - 2, 0.01));
      expect(focusedLabel(tester), 'System');
      expect(single(tester).told, isEmpty);
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Light');
      final item = itemOf(tester, 'Light');
      expect(item.left, greaterThanOrEqualTo(list.left));
      expect(item.right, lessThanOrEqualTo(list.right));
      expect(single(tester).told, ['light']);
      semantics.dispose();
    });

    testWidgets('with several choices the focus stays where it is, and in '
        'view', (tester) async {
      final semantics = tester.ensureSemantics();
      Widget group(List<String> value) => app(
        SizedBox(
          width: 140,
          child: PmToggleGroup.multiple(
            label: 'Format',
            items: formats,
            value: value,
          ),
        ),
      );
      await tester.pumpWidget(group(const ['bold']));
      await tab(tester);
      final list = tester.getRect(control);
      await tester.pumpWidget(group(const ['underline']));
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Bold');
      expect(itemOf(tester, 'Bold').left, closeTo(list.left + 2, 0.01));
      semantics.dispose();
    });

    testWidgets('with stretch the items stay as wide as the widest of them '
        'needs, and it scrolls', (tester) async {
      const items = [
        PmToggleGroupItem(value: 'a', label: 'A'),
        PmToggleGroupItem(value: 'b', label: 'Always light'),
        PmToggleGroupItem(value: 'c', label: 'C'),
      ];
      // As wide as the widest alone.
      await tester.pumpWidget(app(Single(items: [items[1]])));
      final widest = tester.getSize(find.byType(Pressable)).width;
      await tester.pumpWidget(
        app(
          const SizedBox(
            width: 240,
            child: Single(value: 'a', stretch: true, items: items),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      expect(list.width, 240);
      for (var at = 0; at < 3; at++) {
        expect(
          tester.getSize(find.byType(Pressable).at(at)).width,
          closeTo(widest, 0.01),
        );
      }
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.end);
      await tester.pumpAndSettle();
      expect(
        tester.getRect(find.byType(Pressable).last).right,
        closeTo(list.right - 2, 0.01),
      );
    });

    testWidgets('with stretch it follows a parent that becomes wider and '
        'narrower', (tester) async {
      Widget group(double width) => app(
        SizedBox(
          width: width,
          child: const Single(value: 'dark', stretch: true),
        ),
      );
      double width() => tester.getSize(find.byType(Pressable).first).width;
      await tester.pumpWidget(group(604));
      expect(width(), 200);
      await tester.pumpWidget(group(100));
      final least = width();
      expect(least, inInclusiveRange(48, 199));
      await tester.pumpWidget(group(604));
      expect(width(), 200);
      await tester.pumpWidget(group(100));
      expect(width(), least);
    });

    testWidgets(
      'with stretch it tells a parent that asks how large it wants to '
      'be',
      (tester) async {
        const group = Single(value: 'dark', stretch: true);
        await tester.pumpWidget(app(const IntrinsicWidth(child: group)));
        final size = tester.getSize(control);
        expect(
          size.width,
          4 + 3 * tester.getSize(find.byType(Pressable).first).width,
        );
        await tester.pumpWidget(
          app(
            const IntrinsicHeight(
              child: Row(
                children: [
                  Expanded(child: group),
                  PmSeparator(orientation: PmSeparatorOrientation.vertical),
                ],
              ),
            ),
          ),
        );
        expect(tester.takeException(), isNull);
        expect(tester.getSize(control).height, size.height);
      },
    );

    testWidgets('a finger scrolls it, and it stays there', (tester) async {
      await tester.pumpWidget(narrow(value: 'system'));
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      await tester.drag(control, const Offset(-60, 0));
      await tester.pumpAndSettle();
      expect(itemOf(tester, 'System').right, lessThan(list.right));
      expect(itemOf(tester, 'System').left, lessThan(list.left));
      expect(single(tester).told, isEmpty);
    });
  });

  testWidgets('an item is 40 high and one with only its icon 48 wide, and the '
      'list has 2 around them', (tester) async {
    await tester.pumpWidget(
      app(
        const Single(
          items: [
            PmToggleGroupItem(
              value: 'eye',
              label: 'Eye',
              icon: PmIcon(PmIcons.eye),
              labelHidden: true,
            ),
          ],
        ),
      ),
    );
    expect(tester.getSize(control), const Size(52, 44));
  });

  for (final stretch in [false, true]) {
    testWidgets('an item with a short label has a press area of 48 by 48 of '
        'its own${stretch ? ', also with stretch in a narrow room' : ''}', (
      tester,
    ) async {
      final told = <String>[];
      final group = PmToggleGroup(
        label: 'Size',
        items: [
          for (final label in ['A', 'B', 'C'])
            PmToggleGroupItem(value: label, label: label),
        ],
        stretch: stretch,
        onValueChange: told.add,
      );
      await tester.pumpWidget(
        app(stretch ? SizedBox(width: 120, child: group) : group),
      );
      for (final (at, value) in ['A', 'B', 'C'].indexed) {
        if (stretch) {
          await Scrollable.ensureVisible(
            tester.element(find.byType(Pressable).at(at)),
            alignment: 0.5,
          );
          await tester.pump();
        }
        final item = tester.getRect(find.byType(Pressable).at(at));
        expect(item.width, 48);
        await expectPressArea(tester, item.center, told: told, value: value);
      }
    });
  }

  testWidgets('with stretch it is as wide as its parent and all items are '
      'equally wide', (tester) async {
    await tester.pumpWidget(
      app(
        const SizedBox(
          width: 500,
          child: Single(
            stretch: true,
            items: [
              PmToggleGroupItem(value: 'a', label: 'A'),
              PmToggleGroupItem(value: 'b', label: 'A longer label'),
            ],
          ),
        ),
      ),
    );
    final list = tester.getRect(control);
    expect(list.width, 500);
    // Each has half of what the padding leaves, and its text in the middle.
    expect(tester.getCenter(find.text('A').first).dx, list.left + 2 + 124);
    expect(
      tester.getCenter(find.text('A longer label').first).dx,
      list.right - 2 - 124,
    );
  });

  testWidgets('where a parent stretches it, it is as wide as its items', (
    tester,
  ) async {
    await tester.pumpWidget(app(const Single(value: 'system')));
    await tester.pumpAndSettle();
    final own = itemOf(tester, 'Dark').right - itemOf(tester, 'System').left;
    await tester.pumpWidget(
      app(const SizedBox(width: 600, child: Single(value: 'system'))),
    );
    await tester.pumpAndSettle();
    final shown = await shownBy(tester);
    final end = itemOf(tester, 'Dark').centerRight;
    expect(end.dx - itemOf(tester, 'System').left, own);
    expect(shown.at(end + const Offset(1, 0)), light.card);
    expect(shown.at(end + const Offset(4, 0)), light.background);
  });

  group('disabled', () {
    /// How much of a colour is left on what it stands on.
    double dimmed(Color shown, Color whole, Color ground) =>
        (shown.r - ground.r) / (whole.r - ground.r);

    testWidgets('a group is dimmed once, with its pill', (tester) async {
      await tester.pumpWidget(
        app(
          const PmToggleGroup(
            label: 'Theme',
            items: [
              PmToggleGroupItem(value: 'light', label: 'Light', disabled: true),
              PmToggleGroupItem(value: 'dark', label: 'Dark'),
            ],
            value: 'light',
            disabled: true,
          ),
        ),
      );
      final shown = await shownBy(tester);
      expect(
        dimmed(
          shown.at(besideTextOf(tester, 'Light')),
          light.primaryFill,
          light.background,
        ),
        closeTo(PmOpacity.base.disabled, 0.02),
      );
    });

    testWidgets('an item is dimmed as a whole, also when it is chosen', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(
          const PmToggleGroup(
            label: 'Theme',
            items: [
              PmToggleGroupItem(value: 'light', label: 'Light', disabled: true),
              PmToggleGroupItem(value: 'dark', label: 'Dark', disabled: true),
            ],
            value: 'light',
          ),
        ),
      );
      final shown = await shownBy(tester);
      expect(
        dimmed(
          shown.at(besideTextOf(tester, 'Light')),
          light.primaryFill,
          light.card,
        ),
        closeTo(PmOpacity.base.disabled, 0.02),
      );
      // The text below the pill does not shine through: only its own colour is on it.
      expect(
        dimmed(
          shown.at(
            tester.getRect(find.text('Light').first).centerLeft +
                const Offset(5, 0),
          ),
          light.primaryOn,
          light.card,
        ),
        closeTo(PmOpacity.base.disabled, 0.1),
      );
      expect(
        dimmed(
          shown.at(
            tester.getRect(find.text('Dark').first).centerLeft +
                const Offset(5, 0),
          ),
          light.mutedForeground,
          light.card,
        ),
        closeTo(PmOpacity.base.disabled, 0.02),
      );
    });
  });

  group('its name', () {
    testWidgets('in a field it takes the label and says the rest', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const FieldScope(
            label: 'Setting',
            description: 'Pick a theme.',
            error: 'Choose one.',
            required: true,
            disabled: true,
            child: PmToggleGroup(items: themes, value: 'light'),
          ),
        ),
      );
      final data = announcedAs(tester, 'Setting');
      expect(data.role, SemanticsRole.radioGroup);
      expect(data.hint, 'Choose one.');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      // The Field dims all that stands in it, and an error looks like nothing here.
      final shown = await shownBy(tester);
      expect(shown.at(besideTextOf(tester, 'Light')), light.primaryFill);
      semantics.dispose();
    });

    testWidgets('without any it is reported', (tester) async {
      final reports = await reportsOf(
        () => tester.pumpWidget(app(const PmToggleGroup(items: themes))),
      );
      expect(reports, [
        'pickman: PmToggleGroup of "system", "light", "dark": '
            'it has no label, no Label names it, and no Field is around it.',
      ]);
    });
  });

  testWidgets('a Toggle in a field keeps its own label', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      app(
        const FieldScope(
          label: 'Format',
          description: 'Choose your format.',
          error: 'Pick something.',
          disabled: true,
          child: PmToggle(label: 'Bold'),
        ),
      ),
    );
    final data = announcedAs(tester, 'Bold');
    expect(data.hint, 'Pick something.');
    expect(data.validationResult, SemanticsValidationResult.invalid);
    expect(data.flagsCollection.isEnabled, Tristate.isFalse);
    // It looks no different because of the error.
    final colors = {
      for (final one in drawnBy(find.byType(PmToggle))) one.color,
    };
    expect(colors, isNot(contains(light.destructiveOutline)));
    semantics.dispose();
  });
}
