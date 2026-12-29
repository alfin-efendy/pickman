// A press within the reach of a control arrives although what stands around the control is smaller, and
// nowhere else. A Switch is 28 high and has a press area of 48, so it reaches 10 up and 10 down.

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

/// Counts how often it is asked where its child stands.
class Asked extends SingleChildRenderObjectWidget {
  const Asked({super.key, super.child});

  @override
  RenderAsked createRenderObject(BuildContext context) => RenderAsked();
}

class RenderAsked extends RenderProxyBox {
  var times = 0;

  @override
  void applyPaintTransform(RenderObject child, Matrix4 transform) {
    times++;
    super.applyPaintTransform(child, transform);
  }
}

void main() {
  /// Who heard a press, in order.
  late List<String> heard;
  setUp(() => heard = []);

  Widget toggle(String name) =>
      PmSwitch(label: name, onCheckedChange: (_) => heard.add(name));

  Finder called(String name) => find.byWidgetPredicate(
    (widget) => widget is PmSwitch && widget.label == name,
  );

  /// Presses 8 above the Switch and 8 below it.
  Future<void> pressAround(WidgetTester tester, String name) async {
    final rect = tester.getRect(called(name));
    await tester.tapAt(rect.topCenter - const Offset(0, 8));
    await tester.tapAt(rect.bottomCenter + const Offset(0, 8));
  }

  testWidgets('in a Row that is as low as the Switch, beside its text', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Reduce motion', style: TextStyle(fontSize: 14)),
            toggle('motion'),
          ],
        ),
      ),
    );
    final row = tester.getRect(find.byType(Row));
    expect(row.height, 28);
    await pressAround(tester, 'motion');
    expect(heard, ['motion', 'motion']);

    final rect = tester.getRect(called('motion'));
    await tester.tapAt(rect.topCenter - const Offset(0, 11));
    await tester.tapAt(rect.centerLeft - const Offset(1, 0));
    expect(heard, hasLength(2));
  });

  testWidgets(
    'a finger that comes from there shows the pressed look, a mouse hover',
    (tester) async {
      await tester.pumpWidget(
        app(
          const SizedBox(
            height: 40,
            child: PmButton(
              label: 'Save',
              size: PmButtonSize.sm,
              variant: PmButtonVariant.secondary,
            ),
          ),
        ),
      );
      final button = find.byType(PmButton);
      final below = tester.getRect(button).bottomCenter + const Offset(0, 3);
      final finger = await tester.startGesture(below);
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), PmColors.light.pressed);
      await finger.up();
      await hoverOver(tester, below);
      await tester.pump(ms160);
      expect(fillOf(button), PmColors.light.hover);
    },
  );

  testWidgets('the nearer of two gets it', (tester) async {
    // 34 from one top to the next, so 6 lie between them.
    await tester.pumpWidget(
      app(
        Column(
          mainAxisSize: MainAxisSize.min,
          spacing: 6,
          children: [toggle('upper'), toggle('lower')],
        ),
      ),
    );
    final upper = tester.getRect(called('upper'));
    await tester.tapAt(upper.bottomCenter + const Offset(0, 2));
    await tester.tapAt(upper.bottomCenter + const Offset(0, 4));
    expect(heard, ['upper', 'lower']);
  });

  testWidgets(
    'a text beside it does not keep it, a neighbour that is pressed does',
    (tester) async {
      await tester.pumpWidget(
        app(
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 20, child: Text('Motion')),
              toggle('motion'),
              GestureDetector(
                onTap: () => heard.add('neighbour'),
                child: const SizedBox(
                  height: 20,
                  width: 48,
                  child: Text('More'),
                ),
              ),
            ],
          ),
        ),
      );
      await pressAround(tester, 'motion');
      expect(heard, ['motion', 'neighbour']);
    },
  );

  testWidgets('a neighbour keeps its own press on every side of a Button', (
    tester,
  ) async {
    Widget neighbour(String name) => GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => heard.add(name),
      child: const SizedBox.square(dimension: 40),
    );
    await tester.pumpWidget(
      app(
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            neighbour('before'),
            PmButton(
              label: 'Show key',
              size: PmButtonSize.iconSm,
              icon: const PmIcon(PmIcons.eye),
              onPress: () => heard.add('button'),
            ),
            neighbour('after'),
          ],
        ),
      ),
    );
    final rect = tester.getRect(find.byType(PmButton));
    await tester.tapAt(rect.centerLeft - const Offset(2, 0));
    await tester.tapAt(rect.centerRight + const Offset(2, 0));
    await tester.tapAt(rect.topCenter - const Offset(0, 2));
    expect(heard, ['before', 'after', 'button']);
  });

  testWidgets('the nearer of two Buttons in a row gets it, too', (
    tester,
  ) async {
    Widget button(String name) => PmButton(
      label: name,
      size: PmButtonSize.iconSm,
      icon: const PmIcon(PmIcons.eye),
      onPress: () => heard.add(name),
    );
    await tester.pumpWidget(
      app(
        Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: [button('left'), button('right')],
        ),
      ),
    );
    final left = tester.getRect(find.byType(PmButton).first);
    await tester.tapAt(left.centerRight + const Offset(1, 0));
    await tester.tapAt(left.centerRight + const Offset(3, 0));
    expect(heard, ['left', 'right']);
  });

  testWidgets('a link beside it keeps its press', (tester) async {
    final link = TapGestureRecognizer()..onTap = () => heard.add('link');
    addTearDown(link.dispose);
    await tester.pumpWidget(
      app(
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text.rich(
              TextSpan(text: 'More', recognizer: link),
              style: const TextStyle(fontSize: 20),
            ),
            toggle('motion'),
          ],
        ),
      ),
    );
    await pressAround(tester, 'motion');
    expect(heard, ['link', 'motion']);
  });

  testWidgets(
    'it is before what stands around it, such as a card that is pressed',
    (tester) async {
      await tester.pumpWidget(
        app(
          GestureDetector(
            onTap: () => heard.add('card'),
            child: Container(
              color: PmColors.light.card,
              padding: const EdgeInsets.all(20),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [toggle('motion')],
              ),
            ),
          ),
        ),
      );
      await pressAround(tester, 'motion');
      expect(heard, ['motion', 'motion']);
    },
  );

  testWidgets('a detector keeps its press from a theme of its own beside it', (
    tester,
  ) async {
    // The theme is as low as its Switch, so what stands beside both is none of its children.
    await tester.pumpWidget(
      app(
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            GestureDetector(
              onTap: () => heard.add('detector'),
              child: SizedBox(
                width: 100,
                height: 40,
                child: ColoredBox(color: PmColors.light.card),
              ),
            ),
            PmTheme(mode: PmMode.dark, child: toggle('motion')),
          ],
        ),
      ),
    );
    final box = tester.getRect(called('motion'));
    await tester.tapAt(box.topCenter - const Offset(0, 5));
    expect(heard, ['detector']);
    await tester.tapAt(box.bottomCenter + const Offset(0, 5));
    expect(heard, ['detector', 'motion']);
  });

  group('what stands above it', () {
    Widget under(Widget above) => app(
      SizedBox(
        width: 200,
        height: 200,
        child: Stack(
          children: [
            Positioned.fill(child: ColoredBox(color: PmColors.light.card)),
            Center(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [toggle('motion')],
              ),
            ),
            above,
          ],
        ),
      ),
    );

    testWidgets('keeps the press, although it does nothing with it', (
      tester,
    ) async {
      // From 4 below the Switch on.
      await tester.pumpWidget(
        under(
          Positioned(
            left: 0,
            right: 0,
            top: 118,
            bottom: 0,
            child: ColoredBox(color: PmColors.light.card),
          ),
        ),
      );
      await pressAround(tester, 'motion');
      expect(heard, ['motion']);
    });

    testWidgets(
      'keeps it also where it covers the Switch and not the press, which it does not hear',
      (tester) async {
        await tester.pumpWidget(
          under(
            Positioned(
              left: 0,
              right: 0,
              top: 86,
              height: 28,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => heard.add('cover'),
              ),
            ),
          ),
        );
        await pressAround(tester, 'motion');
        expect(heard, isEmpty);
      },
    );

    testWidgets('keeps the Switch from a press that it takes itself there', (
      tester,
    ) async {
      // It lets a press through to what lies below it, and is still the first to hear it.
      await tester.pumpWidget(
        under(
          Center(
            child: GestureDetector(
              behavior: HitTestBehavior.translucent,
              onTap: () => heard.add('cover'),
              child: const SizedBox(width: 48, height: 28),
            ),
          ),
        ),
      );
      await tester.tapAt(tester.getCenter(called('motion')));
      expect(heard, ['cover']);
      await pressAround(tester, 'motion');
      expect(heard, ['cover']);
    });
  });

  testWidgets('a ground that is drawn below it does not keep it', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        SizedBox(
          width: 200,
          height: 200,
          child: Stack(
            children: [
              Positioned.fill(
                child: GestureDetector(
                  onTap: () => heard.add('ground'),
                  child: ColoredBox(color: PmColors.light.card),
                ),
              ),
              Center(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [toggle('motion')],
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await pressAround(tester, 'motion');
    expect(heard, ['motion', 'motion']);
  });

  testWidgets('it ends where something around it cuts it off', (tester) async {
    await tester.pumpWidget(
      app(
        SizedBox(
          height: 100,
          child: ListView(
            children: [
              Row(children: [toggle('first')]),
              const SizedBox(height: 300),
              Row(children: [toggle('last')]),
            ],
          ),
        ),
      ),
    );
    // The upper half of its area lies above the list, and the lower one inside.
    await pressAround(tester, 'first');
    expect(heard, ['first']);
    expect(called('last'), findsNothing);
  });

  testWidgets('nothing arrives at what is shut off, or at what is not shown', (
    tester,
  ) async {
    for (final off in [
      (Widget child) => IgnorePointer(child: child),
      (Widget child) => AbsorbPointer(child: child),
      (Widget child) => Opacity(opacity: 0, child: IgnorePointer(child: child)),
    ]) {
      await tester.pumpWidget(
        app(
          off(Row(mainAxisSize: MainAxisSize.min, children: [toggle('off')])),
        ),
      );
      await pressAround(tester, 'off');
      expect(heard, isEmpty);
    }
  });

  testWidgets('the mouse asks what stands around many controls only once', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        Asked(
          child: Column(children: [for (var i = 0; i < 12; i++) toggle('$i')]),
        ),
      ),
    );
    final asked = tester.renderObject<RenderAsked>(find.byType(Asked));
    asked.times = 0;
    // Beside them all, so no control is looked at more closely.
    tester.binding.renderViews.single.hitTest(
      HitTestResult(),
      position: const Offset(5, 300),
    );
    expect(asked.times, 1);
  });

  testWidgets('a route that opens above it takes the press', (tester) async {
    final navigator = GlobalKey<NavigatorState>();
    PageRoute<void> page(Widget child) => PageRouteBuilder<void>(
      opaque: false,
      pageBuilder: (_, _, _) => child,
      transitionDuration: Duration.zero,
    );
    await tester.pumpWidget(
      PmTheme(
        child: WidgetsApp(
          color: PmColors.light.background,
          navigatorKey: navigator,
          onGenerateRoute: (_) => page(
            Center(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [toggle('page')],
              ),
            ),
          ),
        ),
      ),
    );
    await pressAround(tester, 'page');
    expect(heard, ['page', 'page']);
    navigator.currentState!.push(page(const SizedBox.shrink()));
    await tester.pumpAndSettle();
    await pressAround(tester, 'page');
    expect(heard, hasLength(2));
  });
}
