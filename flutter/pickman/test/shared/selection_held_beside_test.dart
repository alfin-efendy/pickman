// A finger that stays down for a while beside the drop of a handle. What lies there has the press from its beginning, as
// it has any other: what it began on decides, whatever stands there when the finger is lifted.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import '../popover/application.dart' as popover;
import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

const _go = Key('go');

void main() {
  final told = <String>[];
  setUp(told.clear);

  Widget input([String start = 'one two', FocusNode? focusNode]) => Writing(
    (value, onValueChange) => PmInput(
      label: 'Limit',
      value: value,
      onValueChange: onValueChange,
      focusNode: focusNode,
    ),
    start: start,
  );

  Widget button(String label, {Key? key = _go, bool disabled = false}) =>
      PmButton(
        key: key,
        label: label,
        size: PmButtonSize.sm,
        disabled: disabled,
        onPress: () => told.add(label),
      );

  /// A group in which the text ends right before its first Button.
  Widget group(List<Widget> buttons, {double width = 242, Widget? field}) =>
      page(
        SizedBox(
          width: width,
          child: PmInputGroup(
            start: 'from',
            input: field ?? input(),
            endButtons: buttons,
          ),
        ),
      );

  Widget below(Widget child, {FocusNode? focusNode}) => page(
    SizedBox(
      width: 300,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [input('one two', focusNode), child],
      ),
    ),
  );

  Widget record(String name) => GestureDetector(
    key: ValueKey(name),
    behavior: HitTestBehavior.opaque,
    onTap: () => told.add(name),
    onLongPress: () => told.add('long $name'),
    child: const SizedBox(key: _go, width: 300, height: 60),
  );

  Widget over(Widget child) => page(
    SizedBox(
      width: 200,
      child: Stack(
        children: [
          input('one two three'),
          Positioned(right: 4, top: 4, bottom: 4, child: child),
        ],
      ),
    ),
  );

  Future<void> show(WidgetTester tester, Widget widget) async {
    tester.clipboard('copied');
    await tester.pumpWidget(widget);
    await tester.longPressAt(
      tester.getTopLeft(find.byType(EditableText).first) +
          const Offset(5.5 * letter, line / 2),
    );
    await tester.settleAll();
    expect(tester.handles, hasLength(2));
  }

  Offset beside(WidgetTester tester) => tester.besideDrop(
    tester.getRect(
      find.byKey(_go).evaluate().isEmpty
          ? find.byType(PmButton)
          : find.byKey(_go),
    ),
    isStart: false,
  );

  // What lies there when the finger goes down, and what does when it is lifted.
  final changes =
      <String, (Widget Function(), Widget Function(), List<String>)>{
        'a Button with another key': (
          () => group([button('Go')]),
          () => group([button('No', key: const Key('no'))]),
          [],
        ),
        'a Button without a key, with another text': (
          () => group([button('Go', key: null)]),
          () => group([button('No', key: null)]),
          [],
        ),
        'a Button that is enabled meanwhile': (
          () => group([button('Go', disabled: true)]),
          () => group([button('Go')]),
          [],
        ),
        'a Button that is disabled meanwhile': (
          () => group([button('Go')]),
          () => group([button('Go', disabled: true)]),
          [],
        ),
        'a new Button in front of the held one': (
          () => group([button('Go')]),
          () => group([
            button('X', key: const Key('x')),
            button('Go'),
          ], width: 280),
          [],
        ),
        'another record of the page': (
          () => below(record('one')),
          () => below(record('two')),
          [],
        ),
        'another Button over the text': (
          () => over(button('Clear')),
          () => over(button('Undo', key: const Key('undo'))),
          [],
        ),
        'a Button over the text, and then only the text': (
          () => over(button('Clear')),
          () => over(const SizedBox()),
          [],
        ),
        'a Button of the group that stays': (
          () => group([button('Go')]),
          () => group([button('Go')]),
          ['Go'],
        ),
        'a Button over the text that stays': (
          () => over(button('Clear')),
          () => over(button('Clear')),
          ['Clear'],
        ),
        'a record that stays': (
          () => below(record('one')),
          () => below(record('one')),
          ['one'],
        ),
        // The handles go with the field, and the press belongs to the Button.
        'a Button beside a field that goes away': (
          () => group([button('Go')]),
          () => group([button('Go')], field: const PmInput(label: 'New')),
          ['Go'],
        ),
      };
  for (final MapEntry(key: name, value: (before, after, expected))
      in changes.entries) {
    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      testWidgets('${kind.name}: $name', (tester) async {
        await show(tester, before());
        final finger = await tester.startGesture(beside(tester), kind: kind);
        await tester.pump(ms50);
        await tester.pumpWidget(after());
        await tester.pump(ms50);
        await finger.up();
        await tester.settleAll();
        expect(told, expected);
      });
    }
  }

  testWidgets('a press on the drop stays with the handle, also where a Button '
      'lies over the text', (tester) async {
    await show(tester, over(button('Clear')));
    final shared = tester.handles[1].intersect(tester.getRect(find.byKey(_go)));
    expect(shared.width > 2 && shared.height > 2, isTrue);
    await tester.tapAt(shared.center);
    await tester.settleAll();
    expect(told, isEmpty);
    expect(tester.selected, 'two');
    expect(tester.handles, hasLength(2));
  });

  testWidgets('a Button looks pressed until the drag begins', (tester) async {
    await show(tester, group([button('Go')]));
    double scale() => tester
        .getRect(
          find.descendant(of: find.byKey(_go), matching: find.text('Go')),
        )
        .width;
    final atRest = scale();
    final finger = await tester.startGesture(beside(tester));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(scale(), lessThan(atRest));
    await finger.moveBy(const Offset(-letter, 0));
    await tester.pump();
    expect(tester.selected, 'tw');
    await tester.pumpAndSettle();
    expect(scale(), atRest);
    await finger.up();
    await tester.settleAll();
    expect(told, isEmpty);
  });

  testWidgets('what lies there is told of a cancel with the first letter, and '
      'after a way that reaches none', (tester) async {
    await show(
      tester,
      below(
        Listener(
          onPointerDown: (_) => told.add('down'),
          onPointerMove: (_) => told.add('move'),
          onPointerUp: (_) => told.add('up'),
          onPointerCancel: (_) => told.add('cancel'),
          child: record('one'),
        ),
      ),
    );
    final finger = await tester.startGesture(beside(tester));
    expect(told, ['down']);
    await finger.moveBy(const Offset(-letter, 0));
    expect(tester.selected, 'tw');
    expect(told, ['down', 'cancel']);
    await finger.moveBy(const Offset(letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'two');
    expect(told, ['down', 'cancel']);

    told.clear();
    final other = await tester.startGesture(beside(tester));
    await other.moveBy(const Offset(0, 5));
    expect(told, ['down']);
    await other.moveBy(const Offset(0, 14));
    expect(told, ['down', 'cancel']);
    await other.moveBy(const Offset(0, -19));
    await other.up();
    await tester.settleAll();
    expect(told, ['down', 'cancel']);
    expect(tester.handles, hasLength(2));
  });

  testWidgets('one that is cancelled presses nothing', (tester) async {
    await show(tester, group([button('Go')]));
    final finger = await tester.startGesture(beside(tester));
    await tester.pump(ms50);
    await finger.cancel();
    await tester.settleAll();
    expect(told, isEmpty);
    expect(tester.handles, hasLength(2));
    await tester.tapAt(beside(tester));
    await tester.settleAll();
    expect(told, ['Go']);
  });

  testWidgets('a second finger on the same Button does nothing', (
    tester,
  ) async {
    await show(tester, group([button('Go')]));
    final at = beside(tester);
    final first = await tester.startGesture(at);
    final second = await tester.startGesture(at);
    await tester.pump(ms50);
    await second.up();
    await tester.pump(ms50);
    expect(told, isEmpty);
    await first.up();
    await tester.settleAll();
    expect(told, ['Go']);
  });

  testWidgets('a page that changes below the finger cancels the press', (
    tester,
  ) async {
    final navigator = GlobalKey<NavigatorState>();
    Route<void> route(Widget child) => PageRouteBuilder<void>(
      pageBuilder: (_, _, _) => child,
      transitionDuration: const Duration(milliseconds: 300),
    );
    await show(
      tester,
      below(
        SizedBox(
          height: 60,
          child: Navigator(
            key: navigator,
            onGenerateRoute: (_) => route(
              Align(alignment: Alignment.topLeft, child: record('one')),
            ),
          ),
        ),
      ),
    );
    final finger = await tester.startGesture(beside(tester));
    await tester.pump(ms50);
    navigator.currentState!.push(route(const SizedBox()));
    await tester.pump();
    await tester.pump(ms50);
    await finger.up();
    await tester.settleAll();
    expect(told, isEmpty);
  });

  testWidgets('a finger that rests on what has a long press gives it that, and '
      'can drag after it', (tester) async {
    await show(tester, below(record('one')));
    final finger = await tester.startGesture(beside(tester));
    await tester.pump(const Duration(seconds: 1));
    expect(told, ['long one']);
    await finger.moveBy(const Offset(-letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'tw');
    expect(told, ['long one']);
    expect(tester.handles, hasLength(2));
  });

  // Each of these takes the focus while the finger is still down.
  final takers = <String, Widget Function(Widget child)>{
    'another text field, which selects a word': (child) => child,
    'a text that can be selected': (child) => SelectableRegion(
      selectionControls: emptyTextSelectionControls,
      child: child,
    ),
  };
  for (final MapEntry(key: name, value: wrap) in takers.entries) {
    testWidgets('a drag brings the focus back from $name', (tester) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await show(
        tester,
        below(
          wrap(
            SizedBox(
              key: _go,
              width: 300,
              child: name.startsWith('another')
                  ? const PmInput(label: 'Next', value: 'aaaa bbbb cccc')
                  : const Text('aaaa bbbb cccc'),
            ),
          ),
          focusNode: node,
        ),
      );
      final finger = await tester.startGesture(beside(tester));
      await tester.pump(const Duration(milliseconds: 600));
      await tester.pump();
      expect(node.hasFocus, isFalse);
      await finger.moveBy(const Offset(-letter, 0));
      await tester.pump();
      expect(node.hasFocus, isTrue);
      await finger.up();
      await tester.settleAll();
      final field = tester.state<EditableTextState>(
        find.byType(EditableText).first,
      );
      expect(
        field.textEditingValue.selection,
        const TextSelection(baseOffset: 4, extentOffset: 6),
      );
      expect(tester.handles, hasLength(2));

      // Lifted without a drag, what lies there keeps it.
      final other = await tester.startGesture(beside(tester));
      await tester.pump(const Duration(milliseconds: 600));
      await other.up();
      await tester.settleAll();
      expect(node.hasFocus, isFalse);
      expect(
        name.startsWith('another') || tester.handles.isEmpty,
        isTrue,
        reason: 'of the field without the focus',
      );
    }, variant: TargetPlatformVariant.all());
  }

  for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.stylus]) {
    testWidgets('${kind.name}: the field keeps its focus until the press is '
        'none of a handle', (tester) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await show(
        tester,
        below(
          const SizedBox(key: _go, width: 300, height: 60),
          focusNode: node,
        ),
      );
      final changes = <bool>[];
      node.addListener(() => changes.add(node.hasFocus));
      final at = beside(tester);
      final finger = await tester.startGesture(at, kind: kind);
      await tester.pump(ms50);
      await finger.moveBy(const Offset(-letter, 0));
      await finger.moveBy(const Offset(letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(changes, isEmpty);
      expect(tester.selected, 'two');

      await tester.tapAt(at, kind: kind);
      await tester.settleAll();
      final withHandle = node.hasFocus;
      expect(tester.handles, isEmpty);
      // The same press where no handle is.
      node.requestFocus();
      await tester.settleAll();
      expect(node.hasFocus, isTrue);
      await tester.tapAt(at, kind: kind);
      await tester.settleAll();
      expect(withHandle, node.hasFocus);
    }, variant: TargetPlatformVariant.all());
  }

  testWidgets('an application that takes the focus for a press outside does so '
      'once, and a drag brings it back', (tester) async {
    final node = FocusNode();
    addTearDown(node.dispose);
    await show(
      tester,
      Actions(
        actions: {
          EditableTextTapOutsideIntent:
              CallbackAction<EditableTextTapOutsideIntent>(
                onInvoke: (intent) {
                  told.add('outside');
                  intent.focusNode.unfocus();
                  return null;
                },
              ),
        },
        child: below(
          const SizedBox(key: _go, width: 300, height: 60),
          focusNode: node,
        ),
      ),
    );
    final at = beside(tester);
    final finger = await tester.startGesture(at);
    await tester.pump(ms50);
    await tester.pump(ms50);
    await finger.moveBy(const Offset(-letter, 0));
    await tester.settleAll();
    expect(node.hasFocus, isTrue);
    await finger.moveBy(const Offset(letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'two');
    expect(tester.handles, hasLength(2));

    told.clear();
    await tester.tapAt(at);
    await tester.settleAll();
    expect(told, ['outside']);
    expect(node.hasFocus, isFalse);
    expect(tester.handles, isEmpty);
  });

  testWidgets('an action of the application may leave a press outside to '
      'Flutter', (tester) async {
    final node = FocusNode();
    addTearDown(node.dispose);
    final action = _Passes();
    await show(
      tester,
      Actions(
        actions: {EditableTextTapOutsideIntent: action},
        child: below(
          const SizedBox(key: _go, width: 300, height: 60),
          focusNode: node,
        ),
      ),
    );
    final at = beside(tester);
    final finger = await tester.startGesture(
      at,
      kind: PointerDeviceKind.stylus,
    );
    await tester.pump(ms50);
    expect(node.hasFocus, isTrue);
    await finger.up();
    await tester.settleAll();
    expect(action.calls, 1);
    expect(node.hasFocus, isFalse);
  }, variant: TargetPlatformVariant.all());

  testWidgets('they go when the field is disabled while a finger rests beside '
      'the drop', (tester) async {
    Widget field({bool disabled = false}) => page(
      SizedBox(
        width: 300,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmInput(
              key: const Key('field'),
              label: 'Limit',
              value: 'one two',
              onValueChange: (_) {},
              disabled: disabled,
            ),
            record('one'),
          ],
        ),
      ),
    );
    await show(tester, field());
    final finger = await tester.startGesture(beside(tester));
    await tester.pump(ms50);
    await tester.pumpWidget(field(disabled: true));
    await tester.pump();
    expect(tester.handles, isEmpty);
    await finger.moveBy(const Offset(-letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.handles, isEmpty);
    // Nothing drags any more, and so close it is a press on the record.
    expect(told, ['one']);
  });

  // Flutter then keeps the events of a finger back for some frames, and those of a pen not.
  for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.stylus]) {
    testWidgets('${kind.name}: with resampled events a press beside the drop '
        'is one on what lies there too', (tester) async {
      final binding = GestureBinding.instance..resamplingEnabled = true;
      addTearDown(() => binding.resamplingEnabled = false);
      // Until the events have come through.
      Future<void> wait() async {
        await tester.pump(const Duration(milliseconds: 100));
        await tester.pump(const Duration(milliseconds: 100));
      }

      await show(tester, group([button('Go')]));
      final at = beside(tester);
      final finger = await tester.startGesture(at, kind: kind);
      await wait();
      await finger.moveBy(const Offset(-letter, 0));
      await wait();
      await finger.up();
      await wait();
      await tester.settleAll();
      expect(tester.selected, 'tw');
      expect(told, isEmpty);

      await tester.tapAt(beside(tester), kind: kind);
      await wait();
      await tester.settleAll();
      expect(told, ['Go']);
      expect(tester.handles, isEmpty);

      // Beside the frame of a narrow field, where the press area of the text goes on.
      await tester.pumpWidget(page(SizedBox(width: 40, child: input('i'))));
      await tester.longPressAt(tester.getCenter(find.byType(EditableText)));
      await wait();
      await tester.settleAll();
      final drop = tester.handles.single;
      final frame = tester.getRect(find.byType(PmInput));
      await tester.tapAt(Offset(frame.right + 2, drop.center.dy), kind: kind);
      await wait();
      await tester.settleAll();
      expect(tester.takeException(), isNull);
      expect(tester.shown.selection.isCollapsed, isTrue);
      expect(tester.handles, isEmpty);
    });
  }

  testWidgets('a text of the group takes a press that lasts some frames', (
    tester,
  ) async {
    await show(tester, group([button('Go')]));
    await tester.selectWordAt(1.5);
    expect(tester.selected, 'one');
    final at = tester.besideDrop(
      tester.getRect(find.text('from')),
      isStart: true,
    );
    final finger = await tester.startGesture(at);
    for (var frame = 0; frame < 10; frame++) {
      tester.binding.scheduleFrame();
      await tester.pump(ms50);
    }
    await finger.up();
    await tester.settleAll();
    expect(tester.editable.widget.focusNode.hasFocus, isTrue);
    expect(tester.shown.selection, const TextSelection.collapsed(offset: 3));
    expect(tester.handles, isEmpty);
  });

  group_('beside a panel', () {
    Future<popover.SettingState> open(WidgetTester tester) async {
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
      return tester.state(find.byType(popover.Setting));
    }

    Offset outside(WidgetTester tester) => Offset(
      tester.handles[1].center.dx,
      tester.getRect(find.byType(PanelBody)).bottom + 2,
    );

    testWidgets('a drag closes nothing, also after a rest', (tester) async {
      final setting = await open(tester);
      for (final rest in [ms50, const Duration(seconds: 1)]) {
        final finger = await tester.startGesture(outside(tester));
        await tester.pump(rest);
        await finger.moveBy(const Offset(letter, 0));
        await finger.moveBy(const Offset(letter, 0));
        await finger.up();
        await tester.settleAll();
        expect(setting.told, isEmpty);
        expect(tester.handles, hasLength(2));
        await tester.selectWordAt(1.5);
      }
    });

    testWidgets('a finger that has rested closes it when it is lifted', (
      tester,
    ) async {
      final setting = await open(tester);
      final finger = await tester.startGesture(outside(tester));
      await tester.pump(const Duration(seconds: 1));
      expect(setting.told, isEmpty);
      await finger.up();
      await tester.settleAll();
      expect(setting.told, [false]);
    });

    testWidgets('one that went down for a panel closes no other one', (
      tester,
    ) async {
      final setting = await open(tester);
      final finger = await tester.startGesture(outside(tester));
      await tester.pump(ms50);
      setting.set(open: false);
      await tester.pumpAndSettle();
      setting.set(open: true);
      await tester.pumpAndSettle();
      await finger.up();
      await tester.settleAll();
      expect(setting.told, isEmpty);
      expect(find.byType(PanelBody), findsOneWidget);
    });
  });
}

/// The name `group` is that of an Input Group above.
const group_ = group;

class _Passes extends Action<EditableTextTapOutsideIntent> {
  var calls = 0;

  @override
  void invoke(EditableTextTapOutsideIntent intent) {
    calls++;
    callingAction?.invoke(intent);
  }
}
