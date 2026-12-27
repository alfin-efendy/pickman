// What an application has beside a control, or below it, goes on hearing what is its own. A Switch
// reaches 10 up and 10 down, so each test meets the neighbour 5 inside its edge at the Switch. The same
// with widgets of Material and Cupertino stands in flutter/gallery/test/material_test.dart.

import 'dart:ui' show ImageFilter;

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart' show hoverOver, ms16;

const fill = ColoredBox(color: Color(0xFF00FF00));

/// A drawing of the application, such as a chart or a map, that hears the finger as a Slider does.
class Chart extends LeafRenderObjectWidget {
  const Chart(this.onDown, {super.key});

  final VoidCallback onDown;

  @override
  RenderObject createRenderObject(BuildContext context) => RenderChart(onDown);
}

class RenderChart extends RenderBox {
  RenderChart(this.onDown);

  final VoidCallback onDown;

  @override
  bool get sizedByParent => true;

  @override
  Size computeDryLayout(BoxConstraints constraints) => constraints.biggest;

  @override
  bool hitTestSelf(Offset position) => true;

  @override
  void handleEvent(PointerEvent event, BoxHitTestEntry entry) {
    if (event is PointerDownEvent) onDown();
  }
}

void main() {
  /// Who heard something, in order.
  late List<String> heard;
  setUp(() => heard = []);

  final toggle = find.byType(PmSwitch);

  Widget app(Widget child) => PmTheme(
    // What is dragged needs an overlay, so this has a route.
    child: WidgetsApp(
      color: PmColors.light.background,
      onGenerateRoute: (_) => PageRouteBuilder<void>(
        transitionDuration: Duration.zero,
        pageBuilder: (_, _, _) => Center(child: child),
      ),
    ),
  );

  Widget motion() =>
      PmSwitch(label: 'Motion', onCheckedChange: (_) => heard.add('switch'));

  /// [neighbour] on top of a Switch. Both begin at the left.
  Widget above(Widget neighbour) => app(
    Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [neighbour, motion()],
    ),
  );

  /// [ground] fills 200 by 200, and the Switch stands on the middle of it.
  Widget on(Widget ground) => app(
    SizedBox.square(
      dimension: 200,
      child: Stack(
        children: [
          Positioned.fill(child: ground),
          Center(child: motion()),
        ],
      ),
    ),
  );

  /// 5 above the Switch.
  Offset beside(WidgetTester tester) =>
      tester.getRect(toggle).topCenter - const Offset(0, 5);

  Future<void> drag(WidgetTester tester, Offset way) async {
    final finger = await tester.startGesture(beside(tester));
    for (var i = 0; i < 10; i++) {
      await finger.moveBy(way / 10);
      await tester.pump(ms16);
    }
    await finger.up();
    await tester.pumpAndSettle();
  }

  Widget list(ScrollController controller) => ListView(
    controller: controller,
    children: const [SizedBox(height: 2000, child: Text('Entries'))],
  );

  ScrollController controller() {
    final controller = ScrollController();
    addTearDown(controller.dispose);
    return controller;
  }

  Future<void> turnWheel(WidgetTester tester) async {
    final mouse = TestPointer(1, PointerDeviceKind.mouse);
    await tester.sendEventToBinding(mouse.hover(beside(tester)));
    await tester.sendEventToBinding(mouse.scroll(const Offset(0, 40)));
    await tester.pumpAndSettle();
  }

  const source = Draggable<int>(
    data: 1,
    feedback: SizedBox.square(dimension: 10),
    child: SizedBox.square(dimension: 40, child: fill),
  );

  Widget target(Size size) => DragTarget<int>(
    onAcceptWithDetails: (_) => heard.add('target'),
    builder: (_, _, _) => SizedBox.fromSize(size: size, child: fill),
  );

  Future<void> drop(WidgetTester tester) async {
    final finger = await tester.startGesture(
      tester.getCenter(find.byType(Draggable<int>)),
    );
    await tester.pump();
    await finger.moveTo(beside(tester));
    await tester.pump();
    await finger.up();
    await tester.pumpAndSettle();
  }

  group('a neighbour', () {
    testWidgets('a chart that hears the finger itself keeps its press', (
      tester,
    ) async {
      await tester.pumpWidget(
        above(
          SizedBox(
            width: 100,
            height: 60,
            child: Chart(() => heard.add('chart')),
          ),
        ),
      );
      await tester.tapAt(beside(tester));
      expect(heard, ['chart']);
    });

    testWidgets('a DragTarget keeps what is dropped on it, and its press', (
      tester,
    ) async {
      await tester.pumpWidget(
        above(
          Column(
            children: [
              source,
              const SizedBox(height: 60),
              target(const Size(100, 60)),
            ],
          ),
        ),
      );
      await drop(tester);
      expect(heard, ['target']);
      await tester.tapAt(beside(tester));
      expect(heard, ['target']);
    });

    testWidgets('a MouseRegion keeps its hover and its press', (tester) async {
      await tester.pumpWidget(
        above(
          MouseRegion(
            onEnter: (_) => heard.add('enter'),
            onExit: (_) => heard.add('exit'),
            child: const SizedBox(width: 100, height: 60, child: fill),
          ),
        ),
      );
      final mouse = await hoverOver(tester, beside(tester));
      expect(heard, ['enter']);
      await mouse.down(beside(tester));
      await mouse.up();
      await mouse.moveTo(Offset.zero);
      await tester.pump();
      expect(heard, ['enter', 'exit']);
    });

    testWidgets('a list keeps its finger and its wheel', (tester) async {
      final scroll = controller();
      await tester.pumpWidget(
        above(SizedBox(width: 100, height: 60, child: list(scroll))),
      );
      await drag(tester, const Offset(0, -50));
      expect(scroll.offset, greaterThan(20));
      scroll.jumpTo(0);
      await turnWheel(tester);
      expect(scroll.offset, 40);
      await tester.tapAt(beside(tester));
      expect(heard, isEmpty);
    });

    testWidgets(
      'a detector in another layer of the same Stack keeps its press',
      (tester) async {
        // Both layers fill the Stack, and what stands in them only touches.
        await tester.pumpWidget(
          app(
            SizedBox(
              width: 200,
              height: 128,
              child: Stack(
                children: [
                  Align(
                    alignment: Alignment.topCenter,
                    child: GestureDetector(
                      onTap: () => heard.add('detector'),
                      child: const SizedBox.square(dimension: 100, child: fill),
                    ),
                  ),
                  Align(alignment: Alignment.bottomCenter, child: motion()),
                ],
              ),
            ),
          ),
        );
        await tester.tapAt(beside(tester));
        expect(heard, ['detector']);
      },
    );
  });

  group('a neighbour that hears nothing leaves the press to the Switch:', () {
    const room = SizedBox(width: 100, height: 60);
    final silent = <String, Widget>{
      'a text': const SizedBox(height: 60, child: Text('Motion')),
      'a box with a colour': const SizedBox(
        width: 100,
        height: 60,
        child: fill,
      ),
      'a decorated box': Container(
        width: 100,
        height: 60,
        margin: const EdgeInsets.all(1),
        alignment: Alignment.bottomLeft,
        decoration: BoxDecoration(border: Border.all(width: 2)),
        child: const Text('Motion'),
      ),
      'a rounded and faded box': const Opacity(
        opacity: 0.5,
        child: ClipRRect(
          child: ColoredBox(color: Color(0xFF00FF00), child: room),
        ),
      ),
      'a box that knows its room': SizedBox(
        width: 100,
        height: 60,
        child: LayoutBuilder(builder: (_, _) => fill),
      ),
      'a table': Table(
        defaultColumnWidth: const FixedColumnWidth(100),
        children: const [
          TableRow(children: [SizedBox(height: 60, child: fill)]),
        ],
      ),
      'a box that takes presses, and that a panel hangs on':
          CompositedTransformTarget(
            link: LayerLink(),
            child: const IgnorePointer(
              ignoring: false,
              child: SizedBox(width: 100, height: 60, child: fill),
            ),
          ),
      'a picture with two filters': ColorFiltered(
        colorFilter: const ColorFilter.mode(Color(0x00000000), BlendMode.dst),
        child: ImageFiltered(
          imageFilter: ImageFilter.blur(sigmaX: 1),
          child: const SizedBox(width: 100, height: 60, child: fill),
        ),
      ),
      'an icon of the kit': const PmIcon(PmIcons.eye),
      'a Spinner of the kit': const PmSpinner(),
      'a theme of its own': const PmTheme(
        mode: PmMode.dark,
        child: SizedBox(width: 100, height: 60, child: fill),
      ),
    };
    silent.forEach((name, neighbour) {
      testWidgets(name, (tester) async {
        await tester.pumpWidget(above(neighbour));
        await tester.tapAt(beside(tester));
        expect(heard, ['switch']);
        await tester.pumpWidget(const SizedBox.shrink());
      });
    });
  });

  group('in a page of slivers, below a Switch,', () {
    Widget page(Widget sliver) => app(
      SizedBox.square(
        dimension: 300,
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Align(alignment: Alignment.topLeft, child: motion()),
            ),
            sliver,
          ],
        ),
      ),
    );
    Offset below(WidgetTester tester) =>
        tester.getRect(toggle).bottomCenter + const Offset(0, 5);

    const text = SizedBox(height: 60, child: Text('Motion'));
    const box = SliverToBoxAdapter(child: text);
    final silent = <String, Widget>{
      'a box': box,
      'a list with room around it': SliverPadding(
        padding: const EdgeInsets.all(1),
        sliver: SliverList.list(children: const [text]),
      ),
      'a list of one height': SliverFixedExtentList.list(
        itemExtent: 60,
        children: const [text],
      ),
      'a list of different heights': SliverVariedExtentList.list(
        itemExtentBuilder: (_, _) => 60,
        children: const [text],
      ),
      'a grid': SliverGrid.count(crossAxisCount: 1, children: const [text]),
      'the rest of the page': const SliverFillRemaining(child: text),
      'the rest of the page, which does not scroll': const SliverFillRemaining(
        hasScrollBody: false,
        child: text,
      ),
      'the rest of the page, which can be pulled': const SliverFillRemaining(
        hasScrollBody: false,
        fillOverscroll: true,
        child: text,
      ),
      'a decorated group': const DecoratedSliver(
        decoration: BoxDecoration(color: Color(0xFF00FF00)),
        sliver: SliverMainAxisGroup(slivers: [box]),
      ),
      'two groups side by side': const SliverCrossAxisGroup(
        slivers: [
          SliverConstrainedCrossAxis(maxExtent: 150, sliver: box),
          SliverConstrainedCrossAxis(maxExtent: 150, sliver: box),
        ],
      ),
      'a faded box': const SliverOpacity(opacity: 0.5, sliver: box),
      'a box that fades': const SliverAnimatedOpacity(
        opacity: 0.5,
        duration: ms16,
        sliver: box,
      ),
      'a box that is shown and takes presses': const SliverOffstage(
        offstage: false,
        sliver: SliverIgnorePointer(ignoring: false, sliver: box),
      ),
    };
    silent.forEach((name, sliver) {
      testWidgets('$name leaves the press to the Switch', (tester) async {
        await tester.pumpWidget(page(sliver));
        await tester.tapAt(below(tester));
        expect(heard, ['switch']);
      });
    });

    testWidgets('a detector keeps its press', (tester) async {
      await tester.pumpWidget(
        page(
          SliverToBoxAdapter(
            child: GestureDetector(
              onTap: () => heard.add('detector'),
              child: const SizedBox(height: 60, child: fill),
            ),
          ),
        ),
      );
      await tester.tapAt(below(tester));
      expect(heard, ['detector']);
    });
  });

  group('what stands around the Switch alone', () {
    testWidgets('hears with it what is brought to it, as a tooltip does', (
      tester,
    ) async {
      await tester.pumpWidget(
        above(
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(width: 60),
              Listener(
                onPointerDown: (_) => heard.add('around'),
                child: PmSwitch(
                  key: const ValueKey('wrapped'),
                  label: 'Sound',
                  onCheckedChange: (_) => heard.add('sound'),
                ),
              ),
            ],
          ),
        ),
      );
      final sound = tester.getRect(find.byKey(const ValueKey('wrapped')));
      await tester.tapAt(sound.topCenter - const Offset(0, 5));
      expect(heard, ['around', 'sound']);
    });

    testWidgets('is given no drop that lies beside it', (tester) async {
      await tester.pumpWidget(
        app(
          DragTarget<int>(
            onAcceptWithDetails: (_) => heard.add('all'),
            builder: (_, _, _) => Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                source,
                const SizedBox(height: 60),
                DragTarget<int>(
                  onAcceptWithDetails: (_) => heard.add('row'),
                  builder: (_, _, _) => motion(),
                ),
              ],
            ),
          ),
        ),
      );
      await drop(tester);
      expect(heard, ['all']);
    });
  });

  // The Switch takes the tap there, as it does on itself, and nothing else.
  group('a ground that the Switch stands on', () {
    testWidgets('keeps the finger that scrolls it, and the wheel', (
      tester,
    ) async {
      final scroll = controller();
      await tester.pumpWidget(on(list(scroll)));
      await drag(tester, const Offset(0, -50));
      expect(scroll.offset, greaterThan(20));
      scroll.jumpTo(0);
      await turnWheel(tester);
      expect(scroll.offset, 40);
      expect(heard, isEmpty);
      await tester.tapAt(beside(tester));
      expect(heard, ['switch']);
    });

    testWidgets('keeps what is dropped on it', (tester) async {
      await tester.pumpWidget(
        on(Stack(children: [target(const Size(200, 200)), source])),
      );
      await drop(tester);
      expect(heard, ['target']);
    });

    testWidgets('keeps its press when it is a chart that hears the finger', (
      tester,
    ) async {
      await tester.pumpWidget(on(Chart(() => heard.add('chart'))));
      await tester.tapAt(beside(tester));
      expect(heard, ['chart']);
      await tester.tap(toggle);
      expect(heard, ['chart', 'switch']);
    });

    testWidgets('keeps its hover', (tester) async {
      await tester.pumpWidget(
        on(MouseRegion(onEnter: (_) => heard.add('enter'), child: fill)),
      );
      await hoverOver(tester, beside(tester));
      expect(heard, ['enter']);
    });
  });
}
