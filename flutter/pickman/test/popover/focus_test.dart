// Where the focus goes when it does not go the plain way: to a control that has to be scrolled to, and past
// a trigger that takes none.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import '../shared/stage.dart';
import 'application.dart';

void main() {
  Rect panel(WidgetTester tester) => tester.getRect(find.byType(PanelBody));

  testWidgets('the control that has it first is scrolled into view, and the '
      'page stays', (tester) async {
    final semantics = tester.ensureSemantics();
    final scroll = ScrollController(initialScrollOffset: 100);
    addTearDown(scroll.dispose);
    await tester.pumpWidget(
      page(
        SingleChildScrollView(
          controller: scroll,
          child: SizedBox(
            height: 2000,
            child: at(
              100,
              350,
              Setting(
                content: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    box(200, 580),
                    const PmButton(label: 'Go'),
                    box(200, 300),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tab(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(focusedLabel(tester), 'Go');
    final go = tester.getRect(button('Go'));
    expect(go.top, greaterThanOrEqualTo(panel(tester).top));
    expect(go.bottom, lessThanOrEqualTo(panel(tester).bottom));
    expect(scroll.offset, 100);
    semantics.dispose();
  });

  testWidgets('one that is in view already does not move the content', (
    tester,
  ) async {
    await tester.pumpWidget(
      page(
        at(
          100,
          250,
          Setting(
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const PmButton(label: 'Go'),
                box(200, 900),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.tap(button('Settings'));
    await tester.pumpAndSettle();
    expect(tester.getRect(button('Go')).top, panel(tester).top + 16);
  });

  testWidgets('one that was scrolled away comes back into view when the panel '
      'turns round', (tester) async {
    await tester.pumpWidget(
      page(
        at(
          100,
          250,
          Setting(
            open: true,
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const PmButton(label: 'Go'),
                box(200, 900),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final go = button('Go');
    await tester.dragFrom(panel(tester).center, const Offset(0, -400));
    await tester.pumpAndSettle();
    expect(tester.getRect(go).bottom, lessThan(panel(tester).top));
    final setting = tester.state<SettingState>(find.byType(Setting));
    setting.set(open: false);
    await tester.pump();
    await tester.pump(ms16);
    setting.set(open: true);
    await tester.pumpAndSettle();
    expect(tester.getRect(go).top, greaterThanOrEqualTo(panel(tester).top));
  });

  group('past a trigger that takes no focus', () {
    /// An open panel with one control, whose trigger is no control that can have the focus then.
    Future<void> openOver(WidgetTester tester, Widget Function() end) async {
      final isOn = ValueNotifier(true);
      addTearDown(isOn.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              const PmButton(label: 'Before'),
              const PmButton(label: 'Just before'),
              PmPopover(
                trigger: ValueListenableBuilder(
                  valueListenable: isOn,
                  builder: (_, isOn, _) =>
                      isOn ? const PmButton(label: 'Settings') : end(),
                ),
                label: 'Settings panel',
                content: const PmButton(label: 'Inside'),
              ),
              const SizedBox(height: 200),
              const PmButton(label: 'After'),
              const PmButton(label: 'Last'),
            ],
          ),
        ),
      );
      await tester.tap(button('Settings'));
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inside');
      isOn.value = false;
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Inside');
    }

    Widget disabled() => const PmButton(label: 'Settings', disabled: true);

    testWidgets('Tab goes on to what follows it', (tester) async {
      final semantics = tester.ensureSemantics();
      await openOver(tester, disabled);
      await tab(tester);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'After');
      expect(find.byType(PanelBody), findsNothing);
      semantics.dispose();
    });

    testWidgets('Shift+Tab goes back to what stands before it', (tester) async {
      final semantics = tester.ensureSemantics();
      await openOver(tester, disabled);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tab(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(focusedLabel(tester), 'Just before');
      expect(find.byType(PanelBody), findsNothing);
      semantics.dispose();
    });
  });

  testWidgets('the place of a trigger is no stop for Tab', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      page(
        const Column(
          children: [
            PmButton(label: 'Before'),
            Setting(),
            PmButton(label: 'After'),
          ],
        ),
      ),
    );
    for (final label in ['Before', 'Settings', 'After', 'Before']) {
      await tab(tester);
      expect(focusedLabel(tester), label);
    }
    semantics.dispose();
  });
}
