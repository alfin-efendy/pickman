// The base of a panel under one that does not stand beside its trigger, such as a card from the bottom.

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/presence.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';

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
