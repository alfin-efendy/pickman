// The caret of an Input and of a Textarea: how wide it is, and that the text stands where it stood when Flutter
// drew the caret 2 wide.

import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart';
import 'text_stage.dart';

/// The padding of both at each side.
const padding = 16.0;

/// A field whose text has [room].
Widget field(
  Widget child,
  double room, {
  TextDirection direction = TextDirection.ltr,
}) => page(
  SizedBox(width: room + 2 * padding, child: child),
  direction: direction,
);

extension on WidgetTester {
  RenderEditable get text => editable.renderEditable;

  /// Where the text begins and ends at most, in the window.
  Rect get room {
    final frame = getRect(
      find.byWidgetPredicate(
        (widget) => widget is PmInput || widget is PmTextarea,
      ),
    );
    return Rect.fromLTRB(
      frame.left + padding,
      frame.top,
      frame.right - padding,
      frame.bottom,
    );
  }

  /// The place of these letters, in the window.
  List<Rect> letters(int start, int end) => [
    for (final box in text.getBoxesForSelection(
      TextSelection(baseOffset: start, extentOffset: end),
    ))
      box.toRect().shift(text.localToGlobal(Offset.zero)),
  ];
}

void main() {
  for (final (name, child) in [
    ('PmInput', const PmInput(label: 'Name')),
    ('PmTextarea', const PmTextarea(label: 'Name')),
  ]) {
    for (final ratio in [1, 2, 3]) {
      testWidgets('$name: it is 1 wide and crisp where a pixel is 1/$ratio', (
        tester,
      ) async {
        tester.view
          ..devicePixelRatio = ratio.toDouble()
          ..physicalSize = const Size(800, 600) * ratio.toDouble();
        addTearDown(tester.view.reset);
        // Between two pixels of the screen.
        await tester.pumpWidget(
          page(
            Padding(
              padding: const EdgeInsets.only(left: 1.4),
              child: SizedBox(width: 232, child: child),
            ),
          ),
        );
        await tester.tap(find.byType(EditableText));
        await tester.pump();
        expect(tester.editable.cursorCurrentlyVisible, isTrue);

        final screen = tester.renderObject<RenderRepaintBoundary>(
          find.byType(RepaintBoundary).first,
        );
        final image = (await tester.runAsync(
          () => screen.toImage(pixelRatio: ratio.toDouble()),
        ))!;
        final bytes = (await tester.runAsync(
          () => image.toByteData(format: ui.ImageByteFormat.rawRgba),
        ))!;
        final room = tester.room;
        final row = (tester.getRect(find.byType(EditableText)).top + line / 2);
        final colors = [
          for (
            var x = (room.left * ratio).floor() - 2;
            x < room.right * ratio;
            x++
          )
            bytes.getUint32(((row * ratio).floor() * image.width + x) * 4),
        ];
        image.dispose();
        int rgba(Color color) =>
            (color.toARGB32() << 8 & 0xffffff00) | color.toARGB32() >>> 24;
        final caret = colors.where((color) => color != rgba(light.background));
        expect(caret, List.filled(ratio, rgba(light.foreground)));
      });
    }
  }

  // Flutter keeps room for its caret at the right of the text: 1 and the width of the caret.
  group('beside it stands as much room as beside a caret of 2:', () {
    testWidgets('a text that is too long ends in the same place', (
      tester,
    ) async {
      final long = 'a' * 20;
      await tester.pumpWidget(field(PmInput(label: 'Name', value: long), 200));
      await tester.tap(find.byType(EditableText));
      await tester.pumpAndSettle();
      tester.editable.userUpdateTextEditingValue(
        TextEditingValue(
          text: long,
          selection: const TextSelection.collapsed(offset: 20),
        ),
        SelectionChangedCause.keyboard,
      );
      await tester.pumpAndSettle();
      expect(tester.letters(19, 20).single.right, tester.room.right - 2);
    });

    testWidgets('a text that is too long is cut in the same place', (
      tester,
    ) async {
      await tester.pumpWidget(
        field(PmInput(label: 'Name', value: 'a' * 20), 200),
      );
      final shown = await shownBy(tester);
      final Rect(:left, :right, :center) = tester.room;
      expect(shown.at(Offset(left + 0.5, center.dy)), light.foreground);
      expect(shown.at(Offset(right - 0.5, center.dy)), light.foreground);
      expect(shown.at(Offset(right + 0.5, center.dy)), light.background);
    });

    testWidgets('a text from right to left begins in the same place', (
      tester,
    ) async {
      for (final make in [PmInput.new, PmTextarea.new]) {
        await tester.pumpWidget(
          field(
            make(label: 'Name', value: 'שלום'),
            200,
            direction: TextDirection.rtl,
          ),
        );
        expect(tester.letters(0, 1).single.right, tester.room.right - 3);
      }
    });

    testWidgets('a text of several lines wraps at the same place', (
      tester,
    ) async {
      for (final (room, rows) in [(73.0, 1), (72.0, 2)]) {
        await tester.pumpWidget(
          field(const PmTextarea(label: 'Name', value: 'aa aa'), room),
        );
        final tops = {for (final box in tester.letters(0, 5)) box.top};
        expect(tops, hasLength(rows), reason: 'in a room of $room');
      }
    });
  });
}
