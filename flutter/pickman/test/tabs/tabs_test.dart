// What the cases of design/components/tabs.json cannot say.

import 'dart:ui';

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/press.dart';

import '../shared/stage.dart';

const light = PmColors.light;

/// The spring `pill` after 100 ms, from design/vectors/springs.json.
const pillAfter100 = 0.406783;

/// The line lets what it lies on shine through.
final lineOnPage = Color(
  Color.alphaBlend(light.border, light.background).toARGB32(),
);

final control = find.byType(PmTabs);

const settings = [
  PmTabsItem(value: 'general', label: 'General', content: Text('First panel')),
  PmTabsItem(value: 'model', label: 'Model', content: Text('Second panel')),
  PmTabsItem(
    value: 'permissions',
    label: 'Permissions',
    content: Text('Third panel'),
  ),
];

/// Holds the value of Tabs, as an application does.
class Settings extends StatefulWidget {
  const Settings({
    super.key,
    this.value,
    this.items = settings,
    this.variant = PmTabsVariant.pill,
    this.stretch = false,
  });

  final String? value;
  final List<PmTabsItem> items;
  final PmTabsVariant variant;
  final bool stretch;

  @override
  State<Settings> createState() => SettingsState();
}

class SettingsState extends State<Settings> {
  late String? value = widget.value;
  final told = <String>[];

  void set(String? next) => setState(() => value = next);

  @override
  Widget build(BuildContext context) => PmTabs(
    label: 'Settings',
    items: widget.items,
    value: value,
    onValueChange: (next) {
      told.add(next);
      set(next);
    },
    variant: widget.variant,
    stretch: widget.stretch,
  );
}

void main() {
  SettingsState tabs(WidgetTester tester) =>
      tester.state(find.byType(Settings));

  /// The place of a tab: that of its text, with its padding and its height.
  Rect tabOf(WidgetTester tester, String label, {bool isLine = false}) {
    final text = tester.getRect(find.text(label).first);
    final (across, down) = isLine ? (12.0, 24.0) : (14.0, 20.0);
    return Rect.fromLTRB(
      text.left - across,
      text.center.dy - down,
      text.right + across,
      text.center.dy + down,
    );
  }

  Offset besideTextOf(WidgetTester tester, String label) =>
      tabOf(tester, label).topCenter + const Offset(0, 5);

  group('the variant pill', () {
    testWidgets('the chosen tab stands on its pill in primary.on, and the '
        'others in mutedForeground on the list', (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'model')));
      final shown = await shownBy(tester);
      Set<Color> colors(String label) =>
          shown.within(tester.getRect(find.text(label).first));
      expect(shown.at(besideTextOf(tester, 'Model')), light.primaryFill);
      expect(colors('Model'), contains(light.primaryOn));
      expect(shown.at(besideTextOf(tester, 'General')), light.card);
      expect(colors('General'), contains(light.mutedForeground));
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('the text changes its colour at the edge of the pill while it '
        'passes', (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      await tester.pumpAndSettle();
      final from = tabOf(tester, 'General');
      final to = tabOf(tester, 'Permissions');
      tabs(tester).set('permissions');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      final left = from.left + (to.left - from.left) * pillAfter100;
      final right = left + from.width + (to.width - from.width) * pillAfter100;
      final shown = await shownBy(tester);
      final seen = <bool>{};
      for (final label in ['General', 'Model', 'Permissions']) {
        final text = tester.getRect(find.text(label).first);
        for (var x = text.left.ceil() + 1; x < text.right - 1; x++) {
          if ((x - left).abs() < 2 || (x - right).abs() < 2) continue;
          final isInside = x > left && x < right;
          final color = shown.at(Offset(x.toDouble(), text.center.dy));
          expect(
            color,
            isInside
                ? anyOf(light.primaryOn, light.primaryFill)
                : anyOf(light.mutedForeground, light.card),
          );
          if (color == light.primaryOn) seen.add(true);
          if (color == light.mutedForeground) seen.add(false);
        }
      }
      expect(seen, {true, false});
    });

    testWidgets('its list has 4 around the tabs and between them', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      final general = tabOf(tester, 'General');
      expect(tabOf(tester, 'Model').left - general.right, closeTo(4, 0.01));
      final shown = await shownBy(tester);
      expect(shown.at(general.topCenter - const Offset(0, 3.5)), light.card);
      expect(
        shown.at(general.topCenter - const Offset(0, 5)),
        light.background,
      );
    });
  });

  group('the variant line', () {
    testWidgets('the list has a line along its lower edge only, and the mark '
        'lies on it, 1 high', (tester) async {
      await tester.pumpWidget(
        app(const Settings(value: 'general', variant: PmTabsVariant.line)),
      );
      final general = tabOf(tester, 'General', isLine: true);
      final model = tabOf(tester, 'Model', isLine: true);
      final shown = await shownBy(tester);
      final lowest = general.bottom - 0.5;
      expect(shown.at(Offset(general.center.dx, lowest)), light.primaryOutline);
      expect(shown.at(Offset(model.center.dx, lowest)), lineOnPage);
      // Between two tabs too.
      expect(shown.at(Offset(general.right + 2, lowest)), lineOnPage);
      for (final tab in [general, model]) {
        expect(shown.at(Offset(tab.center.dx, lowest - 1)), light.background);
        expect(
          shown.at(tab.topCenter + const Offset(0, 0.5)),
          light.background,
        );
      }
      expect(
        shown.at(general.centerLeft + const Offset(0.5, 0)),
        light.background,
      );
      expect(
        shown.within(tester.getRect(find.text('General'))),
        contains(light.foreground),
      );
    });

    testWidgets('the mark glides on the spring pill', (tester) async {
      await tester.pumpWidget(
        app(const Settings(value: 'general', variant: PmTabsVariant.line)),
      );
      await tester.pumpAndSettle();
      final from = tabOf(tester, 'General', isLine: true);
      final to = tabOf(tester, 'Permissions', isLine: true);
      tabs(tester).set('permissions');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      final left = from.left + (to.left - from.left) * pillAfter100;
      final right = left + from.width + (to.width - from.width) * pillAfter100;
      final shown = await shownBy(tester);
      final y = from.bottom - 0.5;
      expect(shown.at(Offset(left + 2, y)), light.primaryOutline);
      expect(shown.at(Offset(right - 2, y)), light.primaryOutline);
      expect(shown.at(Offset(left - 2, y)), lineOnPage);
      expect(shown.at(Offset(right + 2, y)), lineOnPage);
    });

    testWidgets('a tab is 48 high', (tester) async {
      await tester.pumpWidget(
        app(
          const Settings(
            variant: PmTabsVariant.line,
            items: [
              PmTabsItem(
                value: 'general',
                label: 'General',
                content: SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
      // The panel is empty, and stands 16 below the list.
      expect(tester.getSize(control).height, 48 + 16);
    });
  });

  group('a new panel', () {
    double opacityOf(WidgetTester tester, String text) => tester
        .widget<Opacity>(
          find
              .ancestor(of: find.text(text), matching: find.byType(Opacity))
              .last,
        )
        .opacity;

    testWidgets('enters with its opacity and from 4 below, and the old one is '
        'gone at once', (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      await tester.pumpAndSettle();
      final top = tester.getRect(find.text('First panel')).top;
      tabs(tester).set('model');
      await tester.pump();
      expect(find.text('First panel'), findsNothing);
      double below() => tester.getRect(find.text('Second panel')).top - top;
      expect(opacityOf(tester, 'Second panel'), 0);
      expect(below(), closeTo(4, 0.001));

      await tester.pump(const Duration(milliseconds: 100));
      final half = opacityOf(tester, 'Second panel');
      expect(half, inExclusiveRange(0.5, 1), reason: 'the curve is out');
      expect(below(), closeTo(4 * (1 - half), 0.001));

      await tester.pump(const Duration(milliseconds: 100));
      expect(opacityOf(tester, 'Second panel'), 1);
      expect(below(), closeTo(0, 0.001));
    });

    testWidgets('does not move under reduced motion, and still fades', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(const Settings(value: 'general'), reduced: true),
      );
      await tester.pumpAndSettle();
      final top = tester.getRect(find.text('First panel')).top;
      tabs(tester).set('model');
      await tester.pump();
      expect(tester.getRect(find.text('Second panel')).top, top);
      expect(opacityOf(tester, 'Second panel'), 0);
    });

    testWidgets('does not enter when the page opens', (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      expect(opacityOf(tester, 'First panel'), 1);
      expect(tester.hasRunningAnimations, isFalse);
    });
  });

  testWidgets(
    'only the chosen panel is drawn and announced, by the name of its '
    'tab',
    (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const Settings(value: 'model')));
      expect(find.text('Second panel'), findsOneWidget);
      expect(find.text('First panel', skipOffstage: false), findsNothing);
      expect(find.text('Third panel', skipOffstage: false), findsNothing);
      final panels = [
        for (final node in allAnnounced(tester))
          if (node.getSemanticsData() case SemanticsData(
            role: SemanticsRole.tabPanel,
            :final label,
          ))
            label,
      ];
      expect(panels, ['Model']);
      announcedAs(tester, 'Second panel');
      semantics.dispose();
    },
  );

  group('Tab goes from the list', () {
    testWidgets('into a panel without anything to focus, which shows the focus '
        'line', (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      await tab(tester);
      await tab(tester);
      final panel = tester.getRect(find.text('First panel'));
      final full = tester.getRect(control);
      final shown = await shownBy(tester);
      expect(shown.at(panel.topLeft - const Offset(0, 3)), light.ring);
      expect(shown.at(panel.bottomLeft + const Offset(0, 2.5)), light.ring);
      // It is as wide as its parent, which here is the window.
      expect(full.width, 800);
    });

    testWidgets('to the Button in a panel that holds one, and the panel shows '
        'nothing', (tester) async {
      final replace = FocusNode();
      addTearDown(replace.dispose);
      await tester.pumpWidget(
        app(
          Settings(
            value: 'model',
            items: [
              settings.first,
              PmTabsItem(
                value: 'model',
                label: 'Model',
                content: Align(
                  alignment: Alignment.centerLeft,
                  heightFactor: 1,
                  child: PmButton(label: 'Replace', focusNode: replace),
                ),
              ),
            ],
          ),
        ),
      );
      await tab(tester);
      await tab(tester);
      expect(replace.hasPrimaryFocus, isTrue);
      final button = tester.getRect(find.byType(PmButton));
      final shown = await shownBy(tester);
      expect(
        shown.at(Offset(button.right + 40, button.top - 3)),
        light.background,
      );
      // And back to the chosen tab in one step.
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      final model = tabOf(tester, 'Model');
      expect(
        (await shownBy(tester)).at(model.topCenter - const Offset(0, 3)),
        light.ring,
      );
    });
  });

  group('a panel', () {
    /// What a screen reader gets of the panel.
    SemanticsFlags panel(WidgetTester tester) =>
        allAnnounced(tester)
            .map((node) => node.getSemanticsData())
            .singleWhere((data) => data.role == SemanticsRole.tabPanel)
            .flagsCollection;

    const text = Text('A text');
    const button = Align(heightFactor: 1, child: PmButton(label: 'Replace'));
    Widget tabsWith(Widget content) => app(
      PmTabs(
        label: 'Settings',
        items: [
          PmTabsItem(value: 'model', label: 'Model', content: content),
          const PmTabsItem(value: 'other', label: 'Other'),
        ],
      ),
    );

    testWidgets('without anything to focus says itself that it can have the '
        'focus and has it', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(tabsWith(text));
      await tester.pump();
      expect(panel(tester).isFocused, Tristate.isFalse);
      await tab(tester);
      expect(panel(tester).isFocused, Tristate.isFalse);
      await tab(tester);
      expect(panel(tester).isFocused, Tristate.isTrue);
      semantics.dispose();
    });

    testWidgets('with a Button says nothing of the focus, and the Button '
        'does', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(tabsWith(button));
      await tester.pump();
      expect(panel(tester).isFocused, Tristate.none);
      await tab(tester);
      await tab(tester);
      expect(panel(tester).isFocused, Tristate.none);
      expect(focusedLabel(tester), 'Replace');
      semantics.dispose();
    });

    testWidgets('whose content changes while a tab has the focus is reached '
        'by the next Tab, or the Button in it', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(tabsWith(text));
      await tab(tester);
      expect(focusedLabel(tester), 'Model');
      await tester.pumpWidget(tabsWith(button));
      await tester.pump();
      expect(focusedLabel(tester), 'Model');
      expect(panel(tester).isFocused, Tristate.none);
      await tab(tester);
      expect(focusedLabel(tester), 'Replace');

      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      expect(focusedLabel(tester), 'Model');
      await tester.pumpWidget(tabsWith(text));
      await tester.pump();
      expect(focusedLabel(tester), 'Model');
      expect(panel(tester).isFocused, Tristate.isFalse);
      await tab(tester);
      expect(panel(tester).isFocused, Tristate.isTrue);
      semantics.dispose();
    });

    testWidgets(
      'takes the focus when its focused Button becomes disabled, but never from outside',
      (tester) async {
        const disabled = Align(
          heightFactor: 1,
          child: PmButton(label: 'Replace', disabled: true),
        );
        await tester.pumpWidget(tabsWith(button));
        await tab(tester);
        await tab(tester);
        expect(focusedLabel(tester), 'Replace');
        await tester.pumpWidget(tabsWith(disabled));
        await tester.pumpAndSettle();
        expect(panel(tester).isFocused, Tristate.isTrue);
        await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
        await tab(tester);
        await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
        expect(focusedLabel(tester), 'Model');
        await tester.pumpWidget(tabsWith(button));
        await tester.pumpAndSettle();
        await tester.pumpWidget(tabsWith(disabled));
        await tester.pumpAndSettle();
        expect(focusedLabel(tester), 'Model');
      },
    );

    testWidgets('whose content changes while it has the focus itself hands it '
        'on and takes it back', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(tabsWith(text));
      await tab(tester);
      await tab(tester);
      expect(panel(tester).isFocused, Tristate.isTrue);
      await tester.pumpWidget(tabsWith(button));
      await tester.pump();
      await tester.pump();
      expect(focusedLabel(tester), 'Replace');
      await tester.pumpWidget(tabsWith(text));
      await tester.pump();
      await tester.pump();
      expect(panel(tester).isFocused, Tristate.isTrue);
      semantics.dispose();
    });
  });

  group('an icon of the application', () {
    for (final variant in PmTabsVariant.values) {
      testWidgets('may have a GlobalKey and a state of its own, in the variant '
          '${variant.name}', (tester) async {
        final key = GlobalKey<LampIconState>();
        LampIcon.mounted = 0;
        await tester.pumpWidget(
          app(
            Settings(
              variant: variant,
              items: [
                PmTabsItem(
                  value: 'lamp',
                  label: 'Lamp',
                  icon: LampIcon(key: key),
                ),
                const PmTabsItem(value: 'box', label: 'Box', icon: BoxIcon()),
              ],
            ),
          ),
        );
        expect(tester.takeException(), isNull);
        expect(LampIcon.mounted, 1);
        final middle = tester.getRect(find.byKey(key)).center;
        final box = tester.getRect(find.byType(BoxIcon).last).center;
        var shown = await shownBy(tester);
        expect(shown.at(middle), LampIcon.off);
        expect(shown.at(box), light.mutedForeground);
        key.currentState!.toggle();
        await tester.pump();
        expect((await shownBy(tester)).at(middle), LampIcon.on);
        tabs(tester).set('box');
        await tester.pumpAndSettle();
        shown = await shownBy(tester);
        expect(shown.at(middle), LampIcon.on);
        expect(
          shown.at(box),
          variant == PmTabsVariant.pill ? light.primaryOn : light.foreground,
        );
      });
    }
  });

  for (final variant in PmTabsVariant.values) {
    for (final stretch in [false, true]) {
      testWidgets('a tab with a short label has a press area of 48 by 48 of '
          'its own in the variant ${variant.name}'
          '${stretch ? ', also with stretch in a narrow room' : ''}', (
        tester,
      ) async {
        final told = <String>[];
        // What is chosen is none of the three, so each press is told.
        final list = PmTabs(
          label: 'List',
          items: [
            for (final label in ['A', 'B', 'C'])
              PmTabsItem(value: label, label: label),
          ],
          value: 'none',
          onValueChange: told.add,
          variant: variant,
          stretch: stretch,
        );
        await tester.pumpWidget(
          app(SizedBox(width: stretch ? 120 : 400, child: list)),
        );
        for (final (at, value) in ['A', 'B', 'C'].indexed) {
          final tab = find.byType(Pressable).at(at);
          await Scrollable.ensureVisible(tester.element(tab), alignment: 0.5);
          await tester.pump();
          final place = tester.getRect(tab);
          expect(place.width, 48);
          await expectPressArea(tester, place.center, told: told, value: value);
        }
      });
    }
  }

  testWidgets('the focus stays with its tab in another order', (tester) async {
    final semantics = tester.ensureSemantics();
    Widget list(List<PmTabsItem> items) =>
        app(PmTabs(label: 'Settings', items: items, value: 'model'));
    await tester.pumpWidget(list(settings));
    await tab(tester);
    expect(focusedLabel(tester), 'Model');
    await tester.pumpWidget(list([settings[1], settings[2], settings[0]]));
    await tester.pump();
    expect(focusedLabel(tester), 'Model');
    expect(
      (await shownBy(tester)).at(besideTextOf(tester, 'Model')),
      light.primaryFill,
    );
    expect(tester.hasRunningAnimations, isFalse);
    semantics.dispose();
  });

  group('in a room that is too narrow', () {
    Widget narrow({String last = 'Charlie', double width = 150}) => app(
      SizedBox(
        width: width,
        child: PmTabs(
          label: 'Test',
          items: [
            const PmTabsItem(value: 'a', label: 'Alpha'),
            const PmTabsItem(value: 'b', label: 'Bravo'),
            PmTabsItem(value: 'c', label: last),
          ],
        ),
      ),
    );

    for (final focus in [false, true]) {
      testWidgets(
        'a manual scroll survives a change of label and width, focus: $focus',
        (tester) async {
          await tester.pumpWidget(narrow());
          if (focus) await tab(tester);
          await tester.pumpAndSettle();
          await tester.drag(find.byType(Scrollable), const Offset(-100, 0));
          await tester.pumpAndSettle();
          final position = tester
              .state<ScrollableState>(find.byType(Scrollable))
              .position;
          final scrolled = position.pixels;
          expect(scrolled, greaterThan(0));
          await tester.pumpWidget(narrow(last: 'Charlie again', width: 140));
          await tester.pumpAndSettle();
          expect(position.pixels, scrolled);
          if (focus) {
            await tester.sendKeyEvent(LogicalKeyboardKey.home);
          } else {
            await tab(tester);
          }
          await tester.pumpAndSettle();
          expect(position.pixels, 0);
        },
      );
    }

    testWidgets('Home brings the first tab back even when it still has focus', (
      tester,
    ) async {
      await tester.pumpWidget(narrow());
      await tab(tester);
      await tester.pumpAndSettle();
      await tester.drag(find.byType(Scrollable), const Offset(-100, 0));
      await tester.pumpAndSettle();
      final position = tester
          .state<ScrollableState>(find.byType(Scrollable))
          .position;
      expect(position.pixels, greaterThan(0));
      await tester.sendKeyEvent(LogicalKeyboardKey.home);
      await tester.pumpAndSettle();
      expect(position.pixels, 0);
    });

    for (final variant in PmTabsVariant.values) {
      testWidgets('a tab that the application chooses comes into view while '
          'the list has the focus, in the variant ${variant.name}', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        final isLine = variant == PmTabsVariant.line;
        await tester.pumpWidget(
          app(
            SizedBox(
              width: 200,
              child: Settings(value: 'general', variant: variant),
            ),
          ),
        );
        await tab(tester);
        await tester.pumpAndSettle();
        final list = tester.getRect(control);
        tabs(tester).set('permissions');
        await tester.pumpAndSettle();
        final last = tabOf(tester, 'Permissions', isLine: isLine);
        expect(last.right, closeTo(list.right - (isLine ? 0 : 4), 0.01));
        expect(find.text('Third panel'), findsOneWidget);
        expect(tabs(tester).told, isEmpty);
        // The focus stays, and the next key leads on from it.
        expect(focusedLabel(tester), 'General');
        await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
        await tester.pumpAndSettle();
        expect(focusedLabel(tester), 'Model');
        final model = tabOf(tester, 'Model', isLine: isLine);
        expect(model.left, greaterThanOrEqualTo(list.left));
        expect(model.right, lessThanOrEqualTo(list.right));
        expect(tabs(tester).told, ['model']);
        semantics.dispose();
      });

      testWidgets('with stretch the tabs stay equally wide and as wide as the '
          'widest needs, and the list scrolls, in the variant '
          '${variant.name}', (tester) async {
        await tester.pumpWidget(app(Settings(variant: variant)));
        final widest = tester.getSize(find.byType(Pressable).last).width;
        await tester.pumpWidget(
          app(
            SizedBox(
              key: const ValueKey('narrow'),
              width: 240,
              child: Settings(
                value: 'general',
                variant: variant,
                stretch: true,
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        for (var at = 0; at < 3; at++) {
          expect(
            tester.getSize(find.byType(Pressable).at(at)).width,
            closeTo(widest, 0.01),
          );
        }
        await tab(tester);
        await tester.sendKeyEvent(LogicalKeyboardKey.end);
        await tester.pumpAndSettle();
        final list = tester.getRect(control);
        expect(
          tester.getRect(find.byType(Pressable).last).right,
          closeTo(list.right - (variant == PmTabsVariant.line ? 0 : 4), 0.01),
        );
      });
    }

    for (final variant in PmTabsVariant.values) {
      testWidgets(
        'End brings the last tab into view, with its whole focus line, '
        'in the variant ${variant.name}',
        (tester) async {
          final isLine = variant == PmTabsVariant.line;
          await tester.pumpWidget(
            app(
              SizedBox(
                width: 240,
                child: Settings(value: 'general', variant: variant),
              ),
            ),
          );
          await tester.pumpAndSettle();
          final list = tester.getRect(control);
          expect(list.width, 240);
          expect(
            tabOf(tester, 'Permissions', isLine: isLine).right,
            greaterThan(list.right),
          );
          await tab(tester);
          await tester.sendKeyEvent(LogicalKeyboardKey.end);
          await tester.pumpAndSettle();
          final last = tabOf(tester, 'Permissions', isLine: isLine);
          expect(last.right, closeTo(list.right - (isLine ? 0 : 4), 0.01));
          final shown = await shownBy(tester);
          expect(shown.at(last.centerRight + const Offset(2.5, 0)), light.ring);
          expect(shown.at(last.topCenter - const Offset(20, 3)), light.ring);
          expect(
            shown.at(last.bottomCenter + const Offset(-20, 2.5)),
            light.ring,
          );
        },
      );
    }

    testWidgets(
      'a tab exactly as wide as the list shows both sides of its focus line',
      (tester) async {
        await tester.pumpWidget(narrow());
        await tester.pumpAndSettle();
        final width = tester.getSize(find.byType(Pressable).first).width;
        await tester.pumpWidget(narrow(width: width));
        await tab(tester);
        await tester.pumpAndSettle();
        final list = tester.getRect(control);
        final tabRect = tester.getRect(find.byType(Pressable).first);
        expect(tabRect.left, list.left);
        expect(tabRect.right, list.right);
        final shown = await shownBy(tester);
        expect(shown.at(tabRect.centerLeft - const Offset(3, 0)), light.ring);
        expect(
          shown.at(tabRect.centerRight + const Offset(2.5, 0)),
          light.ring,
        );
      },
    );

    testWidgets('the chosen tab is in view from the start and when the '
        'application sets it', (tester) async {
      await tester.pumpWidget(
        app(const SizedBox(width: 240, child: Settings(value: 'permissions'))),
      );
      await tester.pumpAndSettle();
      final list = tester.getRect(control);
      expect(tabOf(tester, 'Permissions').right, closeTo(list.right - 4, 0.01));
      tabs(tester).set('general');
      await tester.pumpAndSettle();
      expect(tabOf(tester, 'General').left, closeTo(list.left + 4, 0.01));
    });
  });

  testWidgets(
    'the focus line shows around the tab, and a press takes it away',
    (tester) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      await tab(tester);
      final general = tabOf(tester, 'General');
      var shown = await shownBy(tester);
      expect(shown.at(general.topCenter - const Offset(0, 3)), light.ring);
      await tester.tap(find.text('General').first);
      await tester.pump();
      shown = await shownBy(tester);
      expect(shown.at(general.topCenter - const Offset(0, 3)), light.card);
    },
  );

  for (final variant in PmTabsVariant.values) {
    testWidgets('under the mouse a tab has the colour foreground in the '
        'variant ${variant.name}', (tester) async {
      await tester.pumpWidget(
        app(Settings(value: 'general', variant: variant)),
      );
      await tester.pumpAndSettle();
      // Without the edge of the letters, where a mix of two colours may look like a third one.
      final text = tester.getRect(find.text('Model').first).deflate(5);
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
  }

  testWidgets('a disabled tab is dimmed', (tester) async {
    await tester.pumpWidget(
      app(
        const Settings(
          value: 'general',
          items: [
            PmTabsItem(value: 'general', label: 'General'),
            PmTabsItem(value: 'model', label: 'Model', disabled: true),
          ],
        ),
      ),
    );
    final text = tester.getRect(find.text('Model').first);
    final color = (await shownBy(tester))
        .at(text.centerLeft + const Offset(5, 0));
    final share =
        (color.r - light.card.r) / (light.mutedForeground.r - light.card.r);
    expect(share, closeTo(PmOpacity.base.disabled, 0.02));
  });

  group('edge cases', () {
    testWidgets('without a value the first tab is chosen and nothing fires', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const Settings()));
      expect(find.text('First panel'), findsOneWidget);
      expect(
        announcedAs(tester, 'General').flagsCollection.isSelected,
        Tristate.isTrue,
      );
      expect(tabs(tester).told, isEmpty);
      semantics.dispose();
    });

    testWidgets('a disabled tab that is chosen stays chosen, and Tab lands on '
        'the first one that is not disabled', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const Settings(
            value: 'model',
            items: [
              PmTabsItem(value: 'general', label: 'General'),
              PmTabsItem(
                value: 'model',
                label: 'Model',
                disabled: true,
                content: Text('Second panel'),
              ),
            ],
          ),
        ),
      );
      await tab(tester);
      expect(
        announcedAs(tester, 'General').flagsCollection.isFocused,
        Tristate.isTrue,
      );
      expect(
        announcedAs(tester, 'Model').flagsCollection.isSelected,
        Tristate.isTrue,
      );
      expect(find.text('Second panel'), findsOneWidget);
      expect(tabs(tester).told, isEmpty);
      semantics.dispose();
    });

    testWidgets('with stretch the list is as wide as its parent and all tabs '
        'are equally wide', (tester) async {
      await tester.pumpWidget(
        app(
          const SizedBox(
            width: 412,
            child: Settings(
              value: 'a',
              stretch: true,
              items: [
                PmTabsItem(value: 'a', label: 'A'),
                PmTabsItem(value: 'b', label: 'A longer one'),
              ],
            ),
          ),
        ),
      );
      final list = tester.getRect(control);
      // Of 412, 8 are padding and 4 the gap, so each has 200.
      expect(tester.getCenter(find.text('A').first).dx, list.left + 4 + 100);
      expect(
        tester.getCenter(find.text('A longer one').first).dx,
        list.right - 4 - 100,
      );
      final shown = await shownBy(tester);
      expect(shown.at(list.topRight + const Offset(-30, 2)), light.card);
    });

    testWidgets('without stretch the list is as wide as its tabs', (
      tester,
    ) async {
      await tester.pumpWidget(app(const Settings(value: 'general')));
      final end = tabOf(tester, 'Permissions').centerRight;
      final shown = await shownBy(tester);
      expect(shown.at(end + const Offset(2, 0)), light.card);
      expect(shown.at(end + const Offset(6, 0)), light.background);
    });

    testWidgets('two tabs with one value: the first counts, and it is '
        'reported', (tester) async {
      final semantics = tester.ensureSemantics();
      final reports = await reportsOf(
        () => tester.pumpWidget(
          app(
            const Settings(
              value: 'a',
              items: [
                PmTabsItem(value: 'a', label: 'One'),
                PmTabsItem(value: 'a', label: 'Two'),
              ],
            ),
          ),
        ),
      );
      expect(reports, [
        'pickman: PmTabs "Settings", value "a": '
            'two entries have it. The first counts.',
      ]);
      expect(
        announcedAs(tester, 'Two').flagsCollection.isSelected,
        Tristate.isFalse,
      );
      semantics.dispose();
    });
  });
}
