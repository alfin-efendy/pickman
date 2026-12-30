// The base of a panel under one that does not stand beside its trigger, such as a card from the bottom.

import 'package:flutter/semantics.dart';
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
    this.kind = PanelKind.panel,
    this.firstFocus,
    this.onTabPastEnd,
    this.closesOutside = false,
    this.content = const SizedBox(width: 80, height: 60),
  });

  final PanelKind kind;
  final FocusNode? Function(PanelFocus focus)? firstFocus;
  final void Function(PanelFocus focus, {required bool forward})? onTabPastEnd;
  final bool closesOutside;
  final Widget content;

  @override
  Widget build(BuildContext context) => Panel(
    name: 'Special',
    open: null,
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
