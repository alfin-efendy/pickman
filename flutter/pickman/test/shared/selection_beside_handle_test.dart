// The press area of a handle is larger than its drop, and other things may lie in it: a Button of the group, a text of
// it, or something of the page. A press there that is no drag is one on them.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import '../popover/application.dart' as popover;
import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

const _kinds = [
  PointerDeviceKind.touch,
  PointerDeviceKind.stylus,
  PointerDeviceKind.mouse,
];

void main() {
  final told = <String>[];
  setUp(() {
    told.clear();
    WidgetController.hitTestWarningShouldBeFatal = true;
  });
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  Widget input() => Writing(
    (value, onValueChange) =>
        PmInput(label: 'Limit', value: value, onValueChange: onValueChange),
    start: 'one two',
  );

  Widget go() => PmButton(
    label: 'Go',
    size: PmButtonSize.sm,
    onPress: () => told.add('Go'),
  );

  /// A group in which the text ends right before its Button.
  Future<void> showGroup(WidgetTester tester) async {
    tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        SizedBox(
          // The Input gets the rest, which its seven letters fill.
          width: 242,
          child: PmInputGroup(
            start: 'from',
            input: input(),
            endButtons: [go()],
          ),
        ),
      ),
    );
  }

  /// A point of [target] in the press area of a handle and not on its drop.
  Offset besideDrop(WidgetTester tester, Rect target, {required bool isStart}) {
    final drop = tester.handles[isStart ? 0 : 1];
    final shared = tester.reachOf(isStart: isStart).intersect(target);
    expect(shared.width > 0 && shared.height > 0, isTrue);
    for (final point in [
      shared.topCenter + const Offset(0, 2),
      shared.bottomCenter - const Offset(0, 2),
      shared.centerRight - const Offset(2, 0),
    ]) {
      if (!drop.inflate(1).contains(point)) return point;
    }
    throw TestFailure('the drop covers all of it');
  }

  void expectNone(WidgetTester tester) {
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
  }

  for (final kind in _kinds) {
    testWidgets('${kind.name}: a Button of the group takes its press', (
      tester,
    ) async {
      await showGroup(tester);
      await tester.selectWordAt(5.5);
      expect(tester.selected, 'two');
      final at = besideDrop(
        tester,
        tester.getRect(find.byType(PmButton)),
        isStart: false,
      );
      await tester.tapAt(at, kind: kind);
      await tester.settleAll();
      expect(told, ['Go']);
      expect(tester.editable.widget.focusNode.hasFocus, isFalse);
      expectNone(tester);
    }, variant: TargetPlatformVariant.all());

    testWidgets('${kind.name}: a text of the group puts the caret into the '
        'Input', (tester) async {
      await showGroup(tester);
      await tester.selectWordAt(1.5);
      expect(tester.selected, 'one');
      final at = besideDrop(
        tester,
        tester.getRect(find.text('from')),
        isStart: true,
      );
      await tester.tapAt(at, kind: kind);
      await tester.settleAll();
      expect(tester.editable.widget.focusNode.hasFocus, isTrue);
      expect(tester.shown.selection.isCollapsed, isTrue);
      expectNone(tester);
      expect(told, isEmpty);
    }, variant: TargetPlatformVariant.all());
  }

  testWidgets('a drag that begins over the Button moves the handle, and '
      'presses nothing', (tester) async {
    await showGroup(tester);
    await tester.selectWordAt(5.5);
    final at = besideDrop(
      tester,
      tester.getRect(find.byType(PmButton)),
      isStart: false,
    );
    final finger = await tester.startGesture(at);
    await tester.pump(ms50);
    await finger.moveBy(const Offset(-2 * letter, 0));
    await tester.pump();
    expect(tester.selected, 't');
    await finger.moveBy(const Offset(2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'two');
    expect(told, isEmpty);
    expect(tester.handles, hasLength(2));
    expect(tester.toolbar, isNotNull);
  });

  testWidgets('a finger that rests over the Button holds the handle', (
    tester,
  ) async {
    await showGroup(tester);
    await tester.selectWordAt(5.5);
    final at = besideDrop(
      tester,
      tester.getRect(find.byType(PmButton)),
      isStart: false,
    );
    final finger = await tester.startGesture(at);
    await tester.pump(const Duration(seconds: 1));
    await finger.up();
    await tester.settleAll();
    expect(told, isEmpty);
    expect(tester.selected, 'two');
    expect(tester.toolbar, isNotNull);
  });

  testWidgets('a press on the drop stays with the handle, also over the '
      'Button', (tester) async {
    await showGroup(tester);
    await tester.selectWordAt(5.5);
    final button = tester.getRect(find.byType(PmButton));
    final over = tester.handles[1].intersect(button);
    expect(over.width > 2 && over.height > 2, isTrue);
    await tester.tapAt(over.center);
    await tester.settleAll();
    expect(told, isEmpty);
    expect(tester.selected, 'two');
    expect(tester.handles, hasLength(2));
  });

  testWidgets('what the application has below the field hears one press as it '
      'is, and a list there does not scroll', (tester) async {
    tester.clipboard('copied');
    // What listens in the whole application hears every press from its beginning to its end.
    final held = <int>{};
    void hold(PointerEvent event) {
      if (event is PointerDownEvent) {
        expect(held.add(event.pointer), isTrue);
      } else if (event is PointerUpEvent) {
        expect(held.remove(event.pointer), isTrue);
      }
    }

    await tester.pumpWidget(
      page(
        SizedBox(
          width: 500,
          height: 200,
          child: ListView(
            children: [
              input(),
              Listener(
                onPointerDown: (_) => told.add('down'),
                onPointerUp: (_) => told.add('up'),
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => told.add('tap'),
                  onLongPress: () => told.add('long press'),
                  onScaleUpdate: (_) => told.add('scale'),
                  child: const SizedBox(key: Key('card'), height: 300),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.selectWordAt(5.5);
    final card = tester.getRect(find.byKey(const Key('card')));
    final at = besideDrop(tester, card, isStart: false);
    final router = GestureBinding.instance.pointerRouter;
    router.addGlobalRoute(hold);
    addTearDown(() => router.removeGlobalRoute(hold));
    await tester.tapAt(at);
    await tester.settleAll();
    expect(told, ['down', 'up', 'tap']);
    expect(held, isEmpty);
    expectNone(tester);
    expect(tester.takeException(), isNull);

    told.clear();
    await tester.selectWordAt(5.5);
    final finger = await tester.startGesture(at);
    await finger.moveBy(const Offset(-2 * letter, 0));
    await finger.moveBy(const Offset(0, -60));
    await finger.up();
    await tester.settleAll();
    expect(told, isEmpty);
    expect(tester.getRect(find.byKey(const Key('card'))), card);
  });

  testWidgets('one outside of the panel around the field closes that', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(
      popover.page(
        popover.at(
          100,
          100,
          popover.Setting(content: SizedBox(width: 200, child: input())),
        ),
      ),
    );
    await popover.letOpen(tester);
    await tester.selectWordAt(1.5);
    final panel = tester.getRect(find.byType(PanelBody));
    final beside = tester.reachOf(isStart: false);
    expect(beside.bottom, greaterThan(panel.bottom + 2));
    final setting = tester.state<popover.SettingState>(
      find.byType(popover.Setting),
    );
    await tester.tapAt(tester.handles[1].center);
    await tester.settleAll();
    expect(setting.told, isEmpty, reason: 'on the drop');
    await tester.selectWordAt(1.5);
    await tester.tapAt(Offset(tester.handles[1].center.dx, panel.bottom + 2));
    await tester.settleAll();
    expect(setting.told, [false]);
    expect(find.byType(PanelBody), findsNothing);
  });
}
