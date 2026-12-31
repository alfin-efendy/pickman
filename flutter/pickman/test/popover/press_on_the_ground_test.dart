// A press of the mouse on what is no control in a panel: from then on the panel itself has the focus, so that the keys
// scroll it. Whatever else is pressed there, and with a finger, the focus does what it does without that.

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import 'application.dart';

const _computers = TargetPlatformVariant({
  TargetPlatform.windows,
  TargetPlatform.linux,
  TargetPlatform.macOS,
});

const _keys = [
  (LogicalKeyboardKey.arrowDown, true),
  (LogicalKeyboardKey.arrowUp, false),
  (LogicalKeyboardKey.pageDown, true),
  (LogicalKeyboardKey.pageUp, false),
  (LogicalKeyboardKey.end, true),
  (LogicalKeyboardKey.home, false),
];

void main() {
  final input = FocusNode(debugLabel: 'input');
  final go = FocusNode(debugLabel: 'go');
  final choice = FocusNode(debugLabel: 'choice');
  final outside = FocusNode(debugLabel: 'outside');
  tearDownAll(() {
    for (final node in [input, go, choice, outside]) {
      node.dispose();
    }
  });

  Widget content() => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      PmButton(label: 'Go', focusNode: go),
      PmInput(label: 'Name', value: 'abc', focusNode: input),
      const Text('plain'),
      const PmButton(label: 'Off', disabled: true),
      PmLabel(text: 'Speed', control: choice),
      PmCheckbox(label: 'Fast', focusNode: choice),
      box(100, 2000),
    ],
  );

  /// What has the focus, by the name of its node, and the panel by its own.
  String? focused() => switch (FocusManager.instance.primaryFocus) {
    FocusScopeNode() => 'nobody',
    final node? when node.context!.widget is PanelBody => 'the panel',
    final node?
        when node.debugLabel == null &&
            node.context!.findAncestorWidgetOfExactType<PanelBody>() != null =>
      'the panel',
    final node => node?.debugLabel,
  };

  Future<void> show(WidgetTester tester, {bool isOpen = false}) async {
    await tester.pumpWidget(
      page(
        at(
          100,
          20,
          Row(
            children: [
              Setting(content: content(), open: isOpen),
              PmButton(label: 'Outside', focusNode: outside),
            ],
          ),
        ),
      ),
    );
    if (isOpen) return;
    await letOpen(tester);
    input.requestFocus();
    await tester.pumpAndSettle();
    expect(focused(), 'input');
  }

  Future<void> press(
    WidgetTester tester,
    Finder what, {
    PointerDeviceKind by = PointerDeviceKind.mouse,
  }) async {
    await tester.tapAt(tester.getCenter(what), kind: by);
    await tester.pumpAndSettle();
  }

  double scrolled(WidgetTester tester) =>
      Scrollable.of(tester.element(find.text('plain'))).position.pixels;

  Future<void> tryKeys(WidgetTester tester) async {
    for (final (key, isDown) in _keys) {
      final before = scrolled(tester);
      await tester.sendKeyEvent(key);
      await tester.pumpAndSettle();
      final now = scrolled(tester);
      expect(
        now,
        isDown ? greaterThan(before) : lessThan(before),
        reason: '$key',
      );
    }
  }

  testWidgets('beside a text field that had the focus, the keys scroll', (
    tester,
  ) async {
    await show(tester);
    await press(tester, find.text('plain'));
    expect(focused(), 'the panel');
    expect(focusedNow(), 'Settings panel');
    await tryKeys(tester);
    expect(focused(), 'the panel');
    await pressEscape(tester);
    await tester.pumpAndSettle();
    expect(find.text('plain'), findsNothing);
    expect(focusedNow(), 'Settings');
  }, variant: TargetPlatformVariant.all());

  testWidgets('Tab goes on from there to the controls', (tester) async {
    for (final isBack in [false, true]) {
      await show(tester);
      await press(tester, find.text('plain'));
      if (isBack) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      if (isBack) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(focused(), isBack ? 'choice' : 'go');
      await tester.pumpWidget(const SizedBox());
    }
  }, variant: _computers);

  testWidgets('one that is open from the start takes it too', (tester) async {
    await show(tester, isOpen: true);
    outside.requestFocus();
    await tester.pumpAndSettle();
    await press(tester, find.text('plain'));
    expect(focused(), 'the panel');
    await tryKeys(tester);
  }, variant: _computers);

  testWidgets('a control in there that has the focus keeps it', (tester) async {
    await show(tester);
    go.requestFocus();
    await tester.pumpAndSettle();
    await press(tester, find.text('plain'));
    expect(focused(), 'go');
    await tryKeys(tester);
  }, variant: _computers);

  testWidgets('a press on anything else does what it did', (tester) async {
    for (final (what, by, has) in [
      (button('Go'), PointerDeviceKind.mouse, 'go'),
      (find.byType(PmInput), PointerDeviceKind.mouse, 'input'),
      (find.text('Speed'), PointerDeviceKind.mouse, 'choice'),
      (button('Off'), PointerDeviceKind.mouse, 'nobody'),
      (find.text('plain'), PointerDeviceKind.touch, 'nobody'),
    ]) {
      await show(tester);
      await press(tester, what, by: by);
      expect(focused(), has, reason: '$what, $by');
      await tester.pumpWidget(const SizedBox());
    }
  }, variant: _computers);

  testWidgets('a press outside of the panel does what it did', (tester) async {
    await show(tester);
    await tester.tapAt(const Offset(780, 580), kind: PointerDeviceKind.mouse);
    await tester.pumpAndSettle();
    expect(find.text('plain'), findsNothing);
    expect(focusedNow(), 'Settings');
  }, variant: _computers);
}
