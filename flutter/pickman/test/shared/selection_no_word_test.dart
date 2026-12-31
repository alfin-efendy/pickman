// A finger that rests on a Textarea where no word is: on an empty line, or beside the end of a line. Flutter takes the
// line break for a word there, and "Cut" would join the lines.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

/// What stands around the empty line, the text, the row of that line and where the caret goes.
const _emptyLines = [
  ('between two lines', 'aa\n\nbb', 1, 3),
  ('before the first word', '\nbb', 0, 0),
  ('behind another one', 'aa\n\n\nbb', 2, 4),
  ('at the end', 'aa\n', 1, 3),
  ('of a text from Windows', 'aa\r\n\r\nbb', 1, 4),
];

void main() {
  Future<void> show(
    WidgetTester tester,
    String start, {
    bool readOnly = false,
    TextDirection direction = TextDirection.ltr,
  }) async {
    tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        SizedBox(
          width: 500,
          child: Writing(
            (value, onValueChange) => PmTextarea(
              label: 'Notes',
              value: value,
              onValueChange: onValueChange,
              readOnly: readOnly,
            ),
            start: start,
          ),
        ),
        direction: direction,
      ),
    );
  }

  /// The middle of a row, so many letters from its start.
  Offset at(WidgetTester tester, int row, [double index = 1]) =>
      tester.letterAt(index) + Offset(0, row * line);

  /// Nothing is selected, the caret stands there, and the toolbar has what can act.
  void expectCaret(WidgetTester tester, int offset, {bool readOnly = false}) {
    expect(tester.shown.selection.isCollapsed, isTrue);
    expect(tester.shown.selection.extentOffset, offset);
    expect(tester.handles, isEmpty);
    expect(tester.words, readOnly ? ['Select all'] : ['Paste', 'Select all']);
  }

  for (final (what, text, row, offset) in _emptyLines) {
    for (final readOnly in [false, true]) {
      testWidgets('a long press on an empty line $what selects nothing'
          '${readOnly ? ', read only' : ''}', (tester) async {
        await show(tester, text, readOnly: readOnly);
        await tester.longPressAt(at(tester, row));
        await tester.settleAll();
        expectCaret(tester, offset, readOnly: readOnly);

        // The same with the focus, from another place.
        await tester.tapAt(at(tester, text.startsWith('aa') ? 0 : 1, 0.2));
        await tester.settleAll();
        await tester.longPressAt(at(tester, row));
        await tester.settleAll();
        expectCaret(tester, offset, readOnly: readOnly);
        expect(tester.writing.told, isEmpty);
      }, variant: TargetPlatformVariant.all());
    }
  }

  testWidgets(
    'a finger that moves a little on the empty line selects nothing, and one '
    'that goes on to a word selects that',
    (tester) async {
      await show(tester, 'aa\n\nbb');
      final finger = await tester.startGesture(at(tester, 1));
      await tester.pump(kLongPressTimeout + ms50);
      await finger.moveBy(const Offset(3, 2));
      await tester.pump();
      expect(tester.shown.selection.isCollapsed, isTrue);
      expect(tester.shown.selection.extentOffset, 3);
      await finger.moveTo(at(tester, 2));
      await tester.pump();
      expect(tester.selected, '\nbb');
      await finger.moveTo(at(tester, 1));
      await tester.pump();
      await finger.up();
      await tester.settleAll();
      expectCaret(tester, 3);
    },
    variant: TargetPlatformVariant.all(),
  );

  testWidgets(
    'a long press beside the end of an English line in a text from right to '
    'left selects nothing',
    (tester) async {
      await show(tester, 'aa\nbb', direction: TextDirection.rtl);
      await tester.longPressAt(at(tester, 0));
      await tester.settleAll();
      expectCaret(tester, 2);
    },
    variant: TargetPlatformVariant.all(),
  );

  for (final (what, text, row, offset) in _emptyLines) {
    testWidgets('a second tap that goes aside on an empty line $what selects '
        'nothing', (tester) async {
      await show(tester, text);
      await tester.tapAt(at(tester, row));
      await tester.pump(ms50);
      final finger = await tester.startGesture(at(tester, row));
      for (var step = 0; step < 5; step++) {
        await finger.moveBy(const Offset(8, 0));
        await tester.pump(ms50);
        expect(tester.selected, isEmpty);
      }
      await finger.up();
      await tester.settleAll();
      expectCaret(tester, offset);
    }, variant: TargetPlatformVariant.all());

    testWidgets('three taps on an empty line $what select nothing', (
      tester,
    ) async {
      await show(tester, text);
      for (var tap = 0; tap < 3; tap++) {
        await tester.tapAt(at(tester, row));
        await tester.pump(ms50);
        expect(tester.selected, isEmpty);
      }
      await tester.settleAll();
      expectCaret(tester, offset);
    }, variant: TargetPlatformVariant.all());
  }

  testWidgets('a second tap that goes on to a word selects it', (tester) async {
    await show(tester, 'aa\n\nbb');
    await tester.tapAt(at(tester, 1));
    await tester.pump(ms50);
    final finger = await tester.startGesture(at(tester, 1));
    // Sideways first, or a list around the field would scroll.
    await finger.moveBy(const Offset(40, 0));
    await tester.pump(ms50);
    await finger.moveTo(at(tester, 2, 0.6));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, '\nbb');
    expect(tester.handles, hasLength(2));
  }, variant: TargetPlatformVariant.all());

  testWidgets('three taps beside the end of a line select the line', (
    tester,
  ) async {
    await show(tester, 'one two\nthree');
    for (var tap = 0; tap < 3; tap++) {
      await tester.tapAt(at(tester, 0, 12));
      await tester.pump(ms50);
    }
    await tester.settleAll();
    expect(tester.selected.trim(), 'one two');
    expect(tester.handles, hasLength(2));
  }, variant: TargetPlatformVariant.all());

  testWidgets('two taps on an empty line select nothing', (tester) async {
    await show(tester, 'aa\n\nbb');
    await tester.twiceAt(at(tester, 1));
    expect(tester.shown.selection.isCollapsed, isTrue);
    expect(tester.shown.selection.extentOffset, 3);
    expect(tester.handles, isEmpty);
  }, variant: TargetPlatformVariant.all());

  testWidgets('a long press on a word still selects it, also the last of its '
      'line', (tester) async {
    await show(tester, 'one two\n\nthree');
    await tester.longPressAt(at(tester, 0, 5.5));
    await tester.settleAll();
    expect(tester.selected, 'two');
    expect(tester.handles, hasLength(2));
  }, variant: TargetPlatformVariant.all());
}
