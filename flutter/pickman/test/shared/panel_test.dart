// The base of a panel under one that does not stand beside its trigger, such as a card from the bottom.

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/presence.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_focus.dart';
import 'package:pickman/src/shared/panel_stack.dart';

import '../popover/application.dart';
import 'stage.dart';

const spring = PmSpring(stiffness: 420, damping: 40, mass: 0.5);

/// Comes from below the window, as one move and nothing else.
class Card extends StatelessWidget {
  const Card({super.key, required this.open, this.onOpenChange});

  final bool open;
  final ValueChanged<bool>? onOpenChange;

  static const height = 200.0;

  @override
  Widget build(BuildContext context) => Panel(
    name: 'Card',
    open: open,
    onOpenChange: onOpenChange,
    kind: PanelKind.dialog,
    isModal: true,
    moves: const {
      'y': PresenceMove(
        before: 1,
        there: 0,
        after: 1,
        enters: spring,
        leaves: spring,
      ),
    },
    firstFocus: (focus) => focus.firstControl,
    onTabPastEnd: null,
    closesOutside: true,
    trigger: const PmButton(label: 'Open'),
    builder: (context, scene) => ListenableBuilder(
      listenable: scene.presence,
      builder: (context, card) => Stack(
        children: [
          Positioned(
            left: 0,
            width: scene.window.width,
            top:
                scene.window.bottom -
                height * (1 - scene.presence.valueOf('y')!),
            height: height,
            child: card!,
          ),
        ],
      ),
      child: PanelBody(
        scene: scene,
        semantics: const SemanticsProperties(
          role: SemanticsRole.dialog,
          label: 'Card',
        ),
        child: const SizedBox.expand(key: ValueKey('card')),
      ),
    ),
  );
}

/// A panel in the lower corner of the window that says itself what is special about it.
class Special extends StatelessWidget {
  const Special({
    super.key,
    this.open,
    this.kind = PanelKind.panel,
    this.firstFocus,
    this.onTabPastEnd,
    this.closesOutside = false,
    this.content = const SizedBox(width: 80, height: 60),
  });

  final bool? open;
  final PanelKind kind;
  final FocusNode? Function(PanelFocus focus)? firstFocus;
  final void Function(PanelFocus focus, {required bool forward})? onTabPastEnd;
  final bool closesOutside;
  final Widget content;

  @override
  Widget build(BuildContext context) => Panel(
    name: 'Special',
    open: open,
    onOpenChange: null,
    kind: kind,
    moves: const {},
    firstFocus: firstFocus,
    onTabPastEnd: onTabPastEnd,
    closesOutside: closesOutside,
    trigger: const PmButton(label: 'Special'),
    builder: (context, scene) => Align(
      alignment: Alignment.bottomRight,
      child: PanelBody(
        scene: scene,
        semantics: const SemanticsProperties(label: 'Special panel'),
        child: content,
      ),
    ),
  );
}

void main() {
  final card = find.byKey(const ValueKey('card'));

  Widget show({required bool open, bool reduced = false}) => app(
    Overlay.wrap(
      child: Center(child: Card(open: open)),
    ),
    reduced: reduced,
  );

  testWidgets('it stands where its builder puts it, and moves on a spring', (
    tester,
  ) async {
    await tester.pumpWidget(show(open: false));
    expect([card.evaluate(), panelStack.hasModal], [isEmpty, isFalse]);
    await tester.pumpWidget(show(open: true));
    expect(tester.getRect(card).top, 600);
    expect(panelStack.hasModal, isTrue);
    await tester.pump();
    await tester.pump(ms50);
    expect(tester.getRect(card).top, inExclusiveRange(400, 600));
    await tester.pumpAndSettle();
    expect(tester.getRect(card), const Rect.fromLTWH(0, 400, 800, 200));

    await tester.pumpWidget(show(open: false));
    expect(panelStack.hasModal, isFalse);
    await tester.pump(ms50);
    await tester.pump(ms50);
    expect(tester.getRect(card).top, greaterThan(400));
    await tester.pumpAndSettle();
    expect(card, findsNothing);
  });

  testWidgets('it stands above the keyboard on the screen', (tester) async {
    sizeWindow(tester, const Size(400, 800));
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pumpWidget(show(open: true));
    await tester.pumpAndSettle();
    expect(tester.getRect(card).bottom, 500);
  });

  testWidgets('under reduced motion it is there and gone at once', (
    tester,
  ) async {
    await tester.pumpWidget(show(open: true, reduced: true));
    expect(tester.getRect(card).top, 400);
    await tester.pumpWidget(show(open: false, reduced: true));
    await tester.pump();
    expect(card, findsNothing);
  });

  testWidgets('it is gone when reduced motion comes on its way out', (
    tester,
  ) async {
    await tester.pumpWidget(show(open: true));
    await tester.pumpAndSettle();
    await tester.pumpWidget(show(open: false));
    await tester.pump(ms16);
    expect(card, findsOneWidget);
    await tester.pumpWidget(show(open: false, reduced: true));
    await tester.pump();
    expect(card, findsNothing);
  });

  group('its caller says', () {
    final special = find.descendant(
      of: find.byType(Special),
      matching: find.byType(PanelBody),
    );

    Future<void> open(WidgetTester tester, String label) async {
      await tester.tap(button(label), warnIfMissed: false);
      await tester.pumpAndSettle();
    }

    testWidgets('that it takes no focus, and that a press outside passes it', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final told = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              const Special(kind: PanelKind.tooltip),
              Beside('Page', told),
            ],
          ),
        ),
      );
      await open(tester, 'Special');
      expect(special, findsOneWidget);
      expect(focusedLabel(tester), 'Special');
      await tester.tap(button('Page'));
      await tester.pumpAndSettle();
      expect(told, ['Page']);
      expect(special, findsOneWidget);
      expect(focusedLabel(tester), 'Page');
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(special, findsNothing);
      expect(focusedLabel(tester), 'Page');
      semantics.dispose();
    });

    testWidgets('that one below it closes with the press that passes it', (
      tester,
    ) async {
      final told = <String>[];
      await tester.pumpWidget(
        page(
          Column(
            children: [
              Setting(content: const Special(kind: PanelKind.tooltip)),
              const SizedBox(height: 200),
              Beside('Page', told),
            ],
          ),
        ),
      );
      await open(tester, 'Settings');
      await open(tester, 'Special');
      expect(find.byType(PanelBody), findsNWidgets(2));
      await tester.tap(button('Page'), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(told, isEmpty);
      expect(find.byType(PanelBody), findsNothing);
    });

    testWidgets('which control has the focus first, and what Tab does at the '
        'ends', (tester) async {
      final semantics = tester.ensureSemantics();
      final chosen = FocusNode();
      addTearDown(chosen.dispose);
      await tester.pumpWidget(
        page(
          Center(
            child: Special(
              firstFocus: (_) => chosen,
              // Round and round, as far as this test needs it.
              onTabPastEnd: (focus, {required forward}) =>
                  (forward ? focus.firstControl : chosen)?.requestFocus(),
              content: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const PmButton(label: 'One'),
                  const PmButton(label: 'Two'),
                  PmButton(label: 'Three', focusNode: chosen),
                ],
              ),
            ),
          ),
        ),
      );
      await open(tester, 'Special');
      expect(focusedLabel(tester), 'Three');
      for (final label in ['One', 'Two', 'Three', 'One']) {
        await tab(tester);
        expect(focusedLabel(tester), label);
      }
      expect(special, findsOneWidget);
      semantics.dispose();
    });

    testWidgets('nothing of Tab: the focus stays at the end', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        page(
          Center(
            child: Special(
              firstFocus: (focus) => focus.firstControl,
              content: const PmButton(label: 'One'),
            ),
          ),
        ),
      );
      await open(tester, 'Special');
      await tab(tester);
      expect(focusedLabel(tester), 'One');
      expect(special, findsOneWidget);
      semantics.dispose();
    });

    testWidgets('that it is a toast: Back is not for it', (tester) async {
      final navigator = GlobalKey<NavigatorState>();
      await tester.pumpWidget(page(const SizedBox(), navigator: navigator));
      navigator.currentState!.push(
        PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          pageBuilder: (_, _, _) =>
              const Center(child: Special(kind: PanelKind.toast)),
        ),
      );
      await tester.pumpAndSettle();
      await open(tester, 'Special');
      expect(special, findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(Special), findsNothing, reason: 'the page is left');
    });
  });

  group('its kind says what it stands above', () {
    final body = find.byType(PanelBody);

    /// Whether a press in the middle of the panel in [holder] arrives at it.
    bool isMet(WidgetTester tester, Finder holder) {
      final panel = find.descendant(of: holder, matching: body);
      final target = tester.renderObject(panel);
      final hit = tester.hitTestOnBinding(tester.getCenter(panel));
      return hit.path.any((entry) => entry.target == target);
    }

    testWidgets('a lower panel cannot take a press above it even in the frame '
        'in which it opens', (tester) async {
      final told = <String>[];
      Widget show(bool open) => page(
        Column(
          children: [
            Special(
              open: true,
              closesOutside: true,
              content: Beside('Upper', told),
            ),
            Special(
              open: open,
              kind: PanelKind.dialog,
              closesOutside: true,
              content: Beside('Lower', told),
            ),
          ],
        ),
      );
      await tester.pumpWidget(show(false));
      await tester.pumpAndSettle();
      await tester.pumpWidget(show(true));
      expect(panelStack.top!.kind, PanelKind.panel);
      await tester.tapAt(tester.getCenter(button('Upper')));
      expect(told, ['Upper']);
      await tester.pumpAndSettle();
      expect(body, findsNWidgets(2));
      await tester.tapAt(tester.getCenter(button('Upper')));
      expect(told, ['Upper', 'Upper']);
    });

    testWidgets('the lower panel takes no key meant for the upper one', (
      tester,
    ) async {
      final told = <String>[];
      Widget show({required bool upper, required bool lower}) => page(
        Column(
          children: [
            Special(
              open: upper,
              firstFocus: (focus) => focus.firstControl,
              closesOutside: true,
              content: Beside('Upper', told),
            ),
            Special(
              open: lower,
              kind: PanelKind.dialog,
              firstFocus: (focus) => focus.firstControl,
              closesOutside: true,
              content: Beside('Lower', told),
            ),
          ],
        ),
      );
      await tester.pumpWidget(show(upper: false, lower: false));
      await tester.pumpWidget(show(upper: true, lower: false));
      await tester.pumpAndSettle();
      await tester.pumpWidget(show(upper: true, lower: true));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(told, ['Upper']);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(told, ['Upper', 'Upper']);

      // One that is there from the start has no keys, so they go to the one that opens.
      told.clear();
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(show(upper: true, lower: false));
      await tester.pumpWidget(show(upper: true, lower: true));
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(told, ['Lower']);

      // Unless the user has gone into it.
      told.clear();
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(show(upper: true, lower: false));
      await tester.tap(button('Upper'));
      await tester.pumpWidget(show(upper: true, lower: true));
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(told, ['Upper', 'Upper']);
    });

    testWidgets('bringing one back above a dialog leaves a newer one on top', (
      tester,
    ) async {
      final told = <String>[];
      Widget show(bool open) => page(
        Column(
          children: [
            Special(
              open: true,
              closesOutside: true,
              content: Beside('First', told),
            ),
            Special(open: open, kind: PanelKind.dialog, closesOutside: true),
            Special(
              open: open,
              closesOutside: true,
              content: Beside('Last', told),
            ),
          ],
        ),
      );
      await tester.pumpWidget(show(false));
      await tester.pumpAndSettle();
      await tester.pumpWidget(show(true));
      await tester.pumpAndSettle();
      expect(body, findsNWidgets(3));
      await tester.tapAt(tester.getCenter(button('Last')));
      expect(told, ['Last']);
    });

    testWidgets(
      'the one that turns round gets the first press above its neighbour',
      (tester) async {
        final told = <String>[];
        final first = GlobalKey<SettingState>();
        final next = GlobalKey<SettingState>();
        await tester.pumpWidget(
          page(
            Stack(
              children: [
                at(
                  100,
                  100,
                  Setting(
                    key: first,
                    name: 'First',
                    open: true,
                    content: Beside('One', told),
                  ),
                ),
                at(
                  100,
                  100,
                  Setting(
                    key: next,
                    name: 'Next',
                    content: Beside('Two', told),
                  ),
                ),
              ],
            ),
          ),
        );
        await tester.pumpAndSettle();
        final control = tester.element(button('One'));
        final trigger = tester.element(button('First'));
        first.currentState!.set(open: false);
        next.currentState!.set(open: true);
        await tester.pump();
        await tester.pump(ms40);
        first.currentState!.set(open: true);
        await tester.pump();
        expect(tester.element(button('First')), same(trigger));
        expect(tester.element(button('One')), same(control));
        await tester.tapAt(tester.getCenter(button('One')));
        expect(told, ['One']);
        await tester.pumpAndSettle();
        expect(body, findsNWidgets(2));
      },
    );

    testWidgets('one that opens comes under those of a later kind', (
      tester,
    ) async {
      final isOpen = ValueNotifier(false);
      addTearDown(isOpen.dispose);
      await tester.pumpWidget(
        page(
          Stack(
            children: [
              at(100, 370, Setting(open: true, content: box(100, 80))),
              Align(
                alignment: Alignment.bottomRight,
                child: Special(
                  open: true,
                  kind: PanelKind.tooltip,
                  content: box(120, 100),
                ),
              ),
              at(
                40,
                20,
                ValueListenableBuilder(
                  valueListenable: isOpen,
                  builder: (_, open, _) => Card(open: open),
                ),
              ),
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(body, findsNWidgets(2));
      isOpen.value = true;
      await tester.pumpAndSettle();
      expect(
        tester
            .getRect(card)
            .contains(
              tester.getCenter(
                find.descendant(of: find.byType(Setting), matching: body),
              ),
            ),
        isTrue,
      );
      expect(isMet(tester, find.byType(Setting)), isTrue);
      expect(isMet(tester, find.byType(Special)), isTrue);
      expect(isMet(tester, find.byType(Card)), isTrue);
      expect(
        [for (final panel in panelStack.panels) panel.kind],
        [PanelKind.dialog, PanelKind.panel, PanelKind.tooltip],
      );
      // Also when it turns round on its way out.
      isOpen.value = false;
      await tester.pump();
      await tester.pump(ms50);
      isOpen.value = true;
      await tester.pumpAndSettle();
      expect(isMet(tester, find.byType(Setting)), isTrue);
    });
  });

  testWidgets('the stack tells when a modal one comes and goes, also while the '
      'page is built', (tester) async {
    final heard = <bool>[];
    Widget show({required bool open}) => app(
      Overlay.wrap(
        child: Column(
          children: [
            // As a toast does, which cannot be pressed then.
            ListenableBuilder(
              listenable: panelStack,
              builder: (_, _) {
                heard.add(panelStack.hasModal);
                return const SizedBox();
              },
            ),
            Card(open: open),
          ],
        ),
      ),
    );
    await tester.pumpWidget(show(open: true));
    await tester.pumpAndSettle();
    expect(heard, [false, true]);
    heard.clear();
    await tester.pumpWidget(show(open: false));
    await tester.pumpAndSettle();
    expect(heard.last, isFalse);
  });

  testWidgets('it does not wait for a movement that nobody sees', (
    tester,
  ) async {
    Widget hidden({required bool open}) => app(
      TickerMode(
        enabled: false,
        child: Overlay.wrap(
          child: Center(child: Card(open: open)),
        ),
      ),
    );
    await tester.pumpWidget(hidden(open: true));
    expect(tester.getRect(card).top, 400);
    await tester.pumpWidget(hidden(open: false));
    await tester.pump();
    expect(card, findsNothing);
  });
}
