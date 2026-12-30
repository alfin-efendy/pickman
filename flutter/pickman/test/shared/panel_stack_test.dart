// The order of the open panels, for the kinds that Popover does not have.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/panel_stack.dart';

/// Each that was told to rise, in this order.
final risen = <Trial>[];

class Trial implements StackedPanel {
  Trial(
    this.kind, {
    this.isModal = false,
    this.isCovered = false,
    this.closesOutside = true,
  });

  @override
  final PanelKind kind;

  @override
  final bool isModal;

  @override
  final bool closesOutside;

  @override
  bool isCovered;

  @override
  bool hasFocus = false;

  @override
  StackedPanel? outer;

  @override
  bool isTrigger(FocusNode control) => false;

  var asked = 0;

  @override
  void askToClose() => asked++;

  @override
  void rise() => risen.add(this);
}

void main() {
  late PanelStack stack;
  final added = <Trial>[];
  Trial add(
    PanelKind kind, {
    bool isModal = false,
    bool isCovered = false,
    bool closesOutside = true,
  }) {
    final panel = Trial(
      kind,
      isModal: isModal,
      isCovered: isCovered,
      closesOutside: closesOutside,
    );
    stack.add(panel);
    added.add(panel);
    return panel;
  }

  setUp(() => stack = PanelStack());
  tearDown(() {
    added
      ..forEach(stack.remove)
      ..clear();
  });

  testWidgets('dialogs, other panels, tooltips and toasts lie in this order', (
    _,
  ) async {
    final toast = add(PanelKind.toast);
    final menu = add(PanelKind.panel);
    final tooltip = add(PanelKind.tooltip);
    final dialog = add(PanelKind.dialog);
    final select = add(PanelKind.panel);
    final alert = add(PanelKind.dialog);
    expect(stack.panels, [dialog, alert, menu, select, tooltip, toast]);
    stack.remove(menu);
    expect(stack.panels, [dialog, alert, select, tooltip, toast]);
  });

  testWidgets('those above one that opens rise again, from the lowest', (
    _,
  ) async {
    final toast = add(PanelKind.toast);
    final menu = add(PanelKind.panel);
    risen.clear();
    add(PanelKind.dialog);
    expect(risen, [menu, toast]);
    risen.clear();
    add(PanelKind.toast);
    expect(risen, isEmpty);
  });

  testWidgets('it tells once in a frame that it is another one', (
    tester,
  ) async {
    var told = 0;
    stack.addListener(() => told++);
    final menu = add(PanelKind.panel);
    add(PanelKind.dialog, isModal: true);
    expect(told, 0, reason: 'something may be built right now');
    await tester.pump();
    expect(told, 1);
    stack.remove(menu);
    await tester.pump();
    expect(told, 2);
    stack.remove(menu);
    await tester.pump();
    expect(told, 2);
  });

  testWidgets('one that leaves takes those along that stand in it, and the '
      'fingers in them', (tester) async {
    final popover = add(PanelKind.panel);
    final dialog = add(PanelKind.panel, isModal: true)..outer = popover;
    final deepest = add(PanelKind.panel)..outer = dialog;
    final heard = <Type>[];
    await tester.pumpWidget(
      Listener(
        behavior: HitTestBehavior.opaque,
        onPointerDown: (down) => stack.goDown(down, deepest, isOutside: false),
        onPointerUp: (event) => heard.add(event.runtimeType),
        onPointerCancel: (event) => heard.add(event.runtimeType),
        child: const SizedBox.expand(),
      ),
    );
    final finger = await tester.startGesture(const Offset(50, 50));
    expect([stack.panels.length, stack.hasModal], [3, isTrue]);
    // The two others do not know of it yet.
    stack.remove(popover);
    expect(stack.panels, isEmpty);
    expect([stack.hasModal, stack.top, stack.topForPress], [false, null, null]);
    await tester.pump();
    await finger.up();
    expect(heard, hasLength(1));
    expect('${heard.single}', contains('Cancel'));
  });

  testWidgets('it knows whether a modal one is among them', (_) async {
    add(PanelKind.panel);
    expect(stack.hasModal, isFalse);
    final dialog = add(PanelKind.dialog, isModal: true);
    expect(stack.hasModal, isTrue);
    stack.remove(dialog);
    expect(stack.hasModal, isFalse);
  });

  testWidgets('the topmost is the one that the user can close', (_) async {
    expect(stack.top, isNull);
    final dialog = add(PanelKind.dialog);
    final menu = add(PanelKind.panel);
    add(PanelKind.toast);
    expect(stack.top, menu, reason: 'a toast goes by itself');
    menu.isCovered = true;
    expect(stack.top, dialog);
  });

  testWidgets('a press outside is for the topmost that closes with it, and '
      'passes no modal one', (_) async {
    expect(stack.topForPress, isNull);
    final popover = add(PanelKind.panel);
    final tooltip = add(PanelKind.tooltip, closesOutside: false);
    expect([stack.top, stack.topForPress], [tooltip, popover]);
    final alert = add(PanelKind.panel, isModal: true, closesOutside: false);
    expect(stack.topForPress, isNull);
    alert.isCovered = true;
    expect(stack.topForPress, popover);
  });

  testWidgets('Escape and Back close one, wherever the focus is', (
    tester,
  ) async {
    final focus = FocusNode();
    addTearDown(focus.dispose);
    final heard = <LogicalKeyboardKey>[];
    await tester.pumpWidget(
      Focus(
        focusNode: focus,
        autofocus: true,
        onKeyEvent: (_, event) {
          heard.add(event.logicalKey);
          return KeyEventResult.ignored;
        },
        child: const SizedBox(),
      ),
    );
    final dialog = add(PanelKind.dialog);
    final menu = add(PanelKind.panel);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
    await tester.sendKeyRepeatEvent(LogicalKeyboardKey.escape);
    expect([dialog.asked, menu.asked, heard], [0, 1, isEmpty]);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);
    // What has the focus itself hears the key first.
    heard.clear();
    menu.hasFocus = true;
    await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
    expect([menu.asked, heard], [1, isNotEmpty]);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);

    expect(await tester.binding.handlePopRoute(), isTrue);
    // Each route around the panel hears of the same Back.
    expect(stack.goBack(), isTrue);
    expect([dialog.asked, menu.asked], [0, 2]);
    await tester.pump();
    stack.goBack();
    expect(menu.asked, 3);
    added.forEach(stack.remove);
    expect(await tester.binding.handlePopRoute(), isFalse);
  });
}
