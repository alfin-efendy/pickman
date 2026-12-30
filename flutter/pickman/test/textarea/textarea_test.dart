// What the cases of design/components/textarea.json cannot say. What a Textarea shares with an Input stands
// in test/shared/editable_field_test.dart.

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart';

final control = find.byType(PmTextarea);

/// A Textarea "Notes" whose application takes every change.
Widget notes({
  String start = '',
  num minRows = 2,
  num maxRows = 8,
  String? placeholder,
}) => Writing(
  start: start,
  (value, onValueChange) => PmTextarea(
    label: 'Notes',
    value: value,
    onValueChange: onValueChange,
    minRows: minRows,
    maxRows: maxRows,
    placeholder: placeholder,
  ),
);

/// So many lines, each with its number.
String lines(int count) =>
    [for (var at = 1; at <= count; at++) '$at'].join('\n');

void main() {
  double height(WidgetTester tester) => tester.getSize(control).height;

  testWidgets('it grows from two rows to eight, and then scrolls inside', (
    tester,
  ) async {
    await tester.pumpWidget(page(notes()));
    // Two rows of 20, and 12 above and below.
    expect(height(tester), 64);
    await tester.tap(control);
    await tester.pump();
    for (final (count, expected) in [
      (1, 64.0),
      (2, 64.0),
      (3, 84.0),
      (4, 104.0),
      (8, 184.0),
      (9, 184.0),
    ]) {
      await tester.write(lines(count));
      // It has its height at once.
      expect(height(tester), expected, reason: '$count lines');
      await tester.pumpAndSettle();
      expect(height(tester), expected, reason: '$count lines');
    }

    // The ninth line is in view, and the first one has gone.
    final editable = tester.editable.renderEditable;
    final seen = Offset.zero & editable.size;
    Rect caretAt(int offset) =>
        editable.getLocalRectForCaret(TextPosition(offset: offset));
    expect(seen.top - 1 <= caretAt(17).top, isTrue);
    expect(seen.bottom + 1 >= caretAt(17).bottom, isTrue);
    expect(caretAt(0).bottom, lessThanOrEqualTo(seen.top + 1));

    await tester.write('1');
    expect(height(tester), 64);
  });

  testWidgets('it is 208 wide where the parent sets no limit', (tester) async {
    await tester.pumpWidget(page(UnconstrainedBox(child: notes())));
    expect(tester.getSize(control), const Size(208, 64));
  });

  testWidgets('it keeps the rows that it is given', (tester) async {
    await tester.pumpWidget(page(notes(minRows: 4, maxRows: 5)));
    expect(height(tester), 4 * line + 24);
    await tester.pumpWidget(
      page(notes(start: lines(9), minRows: 4, maxRows: 5)),
    );
    tester.writing.set(lines(9));
    await tester.pumpAndSettle();
    expect(height(tester), 5 * line + 24);
  });

  testWidgets('one row is still one of several lines', (tester) async {
    await tester.pumpWidget(page(notes(minRows: 1, maxRows: 1)));
    expect(height(tester), line + 24);
    await tester.tap(control);
    await tester.pump();
    await tester.write('one\ntwo');
    await tester.pumpAndSettle();
    expect(tester.writing.told, ['one\ntwo']);
    expect(height(tester), line + 24);
  });

  group('one row', () {
    /// In the middle of the window, with room around it.
    Widget row({bool disabled = false}) => page(
      SizedBox(
        width: 300,
        child: PmTextarea(
          label: 'Notes',
          value: 'first second',
          minRows: 1,
          maxRows: 1,
          disabled: disabled,
        ),
      ),
    );
    bool hasFocus(WidgetTester tester) =>
        tester.editable.widget.focusNode.hasFocus;

    testWidgets('takes a press in the 48 around its middle, and looks as '
        'before', (tester) async {
      await tester.pumpWidget(row());
      final place = tester.getRect(control);
      expect(place.size, const Size(300, line + 24));
      expect(
        drawnBy(control).first.shape.outerRect.size,
        const Size(299, line + 23),
      );
      for (final (beside, isIn) in [
        (23.5, true),
        (-23.5, true),
        (24.5, false),
        (-24.5, false),
      ]) {
        for (final x in [place.left + 1, place.center.dx, place.right - 1]) {
          await tester.tapAt(Offset(x, place.center.dy + beside));
          await tester.pump(kDoubleTapTimeout);
          expect(hasFocus(tester), isIn, reason: '$beside beside, at $x');
          expect(tester.testTextInput.isVisible, isIn);
          FocusManager.instance.primaryFocus!.unfocus();
          await tester.pump();
        }
      }
    });

    testWidgets('takes every gesture there as on the text', (tester) async {
      await tester.pumpWidget(row());
      final below = Offset(0, tester.getSize(control).height / 2 + 1);
      await tester.tapAt(tester.letterAt(3.2) + below);
      await tester.pump(const Duration(seconds: 1));
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 3));
      await tester.longPressAt(tester.letterAt(8.5) + below);
      await tester.pumpAndSettle();
      expect(tester.selected, 'second');
      // It is no press outside, which a mouse takes the focus away with.
      await tester.tapAt(
        tester.letterAt(1.2) + below,
        kind: PointerDeviceKind.mouse,
      );
      await tester.pump(kDoubleTapTimeout);
      expect(hasFocus(tester), isTrue);
    }, variant: TargetPlatformVariant.all());

    testWidgets('takes none there while it is disabled', (tester) async {
      await tester.pumpWidget(row(disabled: true));
      await tester.tapAt(tester.getCenter(control) + const Offset(0, 23));
      await tester.pump(kDoubleTapTimeout);
      expect(hasFocus(tester), isFalse);
    });
  });

  testWidgets('rows that cannot be are reported, and it goes on', (
    tester,
  ) async {
    for (final (minRows, maxRows, rows) in [
      (4, 2, 4),
      (0, 8, 1),
      (-1, -2, 1),
    ]) {
      final reports = await reportsOf(
        () => tester.pumpWidget(
          page(
            KeyedSubtree(
              key: UniqueKey(),
              child: notes(minRows: minRows, maxRows: maxRows),
            ),
          ),
        ),
      );
      expect(height(tester), rows * line + 24);
      expect(reports.single, contains('minRows'));
    }
  });

  testWidgets('it makes room for a long placeholder', (tester) async {
    await tester.pumpWidget(
      page(
        SizedBox(width: 200, child: notes(placeholder: 'four of five ' * 4)),
      ),
    );
    final text = tester.getSize(find.text('four of five ' * 4));
    expect(text.height, greaterThan(2 * line));
    expect(height(tester), text.height + 24);
  });

  testWidgets('Tab goes to the next control and leaves the text alone', (
    tester,
  ) async {
    final next = FocusNode();
    addTearDown(next.dispose);
    await tester.pumpWidget(
      page(
        Column(
          children: [
            notes(start: 'one'),
            PmButton(label: 'Save', focusNode: next),
          ],
        ),
      ),
    );
    await tester.tap(control);
    await tester.pump();
    expect(tester.editable.widget.focusNode.hasFocus, isTrue);
    expect(next.hasFocus, isFalse);
    await tab(tester);
    expect(next.hasFocus, isTrue);
    expect(tester.writing.told, isEmpty);
  }, variant: TargetPlatformVariant.all());

  testWidgets('it is announced as a text field of several lines', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(page(notes(start: 'one\ntwo')));
    final data = announcedAs(tester, 'Notes');
    expect(data.flagsCollection.isTextField, isTrue);
    expect(data.flagsCollection.isMultiline, isTrue);
    expect(data.value, 'one\ntwo');
    semantics.dispose();
  });

  testWidgets('it asks for a keyboard with a key for a new line', (
    tester,
  ) async {
    await tester.pumpWidget(page(notes()));
    await tester.tap(control);
    await tester.pump();
    expect(
      tester.testTextInput.setClientArgs,
      request(type: TextInputType.multiline, action: TextInputAction.newline),
    );
    await tester.pumpWidget(page(const PmTextarea(label: 'It', mono: true)));
    await tester.tap(control);
    await tester.pump();
    expect(
      tester.testTextInput.setClientArgs,
      request(
        type: TextInputType.multiline,
        action: TextInputAction.newline,
        isCorrected: false,
      ),
    );
  });

  testWidgets('a pasted text keeps its lines', (tester) async {
    await tester.pumpWidget(page(notes()));
    tester.clipboard('one\ntwo');
    await tab(tester);
    await tester.strike(
      LogicalKeyboardKey.keyV,
      holding: LogicalKeyboardKey.controlLeft,
    );
    expect(tester.writing.told, ['one\ntwo']);
  });
}
