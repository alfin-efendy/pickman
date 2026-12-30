// The keys of an editor inside a panel which can also scroll.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart' show Fields, Writing;
import 'application.dart';

void main() {
  Future<ScrollPosition> open(
    WidgetTester tester, {
    bool multiline = false,
  }) async {
    final content = Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const PmButton(label: 'First'),
        Writing(
          (text, setText) => multiline
              ? PmTextarea(label: 'Notes', value: text, onValueChange: setText)
              : PmInput(label: 'Name', value: text, onValueChange: setText),
        ),
        box(100, 1400),
      ],
    );
    await tester.pumpWidget(
      page(at(100, 100, Setting(open: true, content: content))),
    );
    await tester.pumpAndSettle();
    await tab(tester);
    await tester.pumpAndSettle();
    expect(tester.editable.widget.focusNode.hasPrimaryFocus, isTrue);
    final panel = Scrollable.of(tester.element(find.byType(Writing))).position;
    expect(panel.maxScrollExtent, greaterThan(0));
    return panel;
  }

  testWidgets('the arrows, Home and End move the caret of the Input', (
    tester,
  ) async {
    final panel = await open(tester);
    await tester.write('one');
    await tester.strike(LogicalKeyboardKey.arrowLeft);
    expect(tester.shown.selection.extentOffset, 2);
    await tester.strike(LogicalKeyboardKey.home);
    expect(tester.shown.selection.extentOffset, 0);
    await tester.strike(LogicalKeyboardKey.end);
    expect(tester.shown.selection.extentOffset, 3);
    expect(panel.pixels, 0);
  });

  testWidgets('Page Down in an Input does not scroll the panel', (
    tester,
  ) async {
    final panel = await open(tester);
    await tester.write('one');
    await tester.strike(LogicalKeyboardKey.pageDown);
    await tester.pumpAndSettle();
    expect(panel.pixels, 0);
  });

  testWidgets(
    'Escape goes to the input method while it composes, then closes the panel',
    (tester) async {
      await open(tester);
      final setting = tester.state<SettingState>(find.byType(Setting));
      const composing = TextRange(start: 0, end: 2);
      await tester.write('かな', composing: composing);
      final taken = await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(taken, isFalse, reason: 'the input method still needs the key');
      expect(setting.told, isEmpty);
      expect(tester.shown.composing, composing);
      expect(tester.editable.widget.focusNode.hasPrimaryFocus, isTrue);
      // Only the input method ends the composition.
      await tester.write('か');
      await pressEscape(tester);
      await tester.pumpAndSettle();
      expect(setting.told, [false]);
      expect(find.byType(PmInput), findsNothing);
      expect(tester.testTextInput.hasAnyClients, isFalse);
    },
  );

  testWidgets('the vertical arrows stay in the Textarea', (tester) async {
    final panel = await open(tester, multiline: true);
    await tester.write('one\ntwo');
    await tester.strike(LogicalKeyboardKey.arrowUp);
    expect(tester.shown.selection.extentOffset, 3);
    await tester.strike(LogicalKeyboardKey.arrowDown);
    expect(tester.shown.selection.extentOffset, 7);
    expect(panel.pixels, 0);
  });
}
