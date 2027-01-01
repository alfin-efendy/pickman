// The caret of 1 in a text that scrolls: all of it is drawn at both edges of the field, and no letter stands
// elsewhere than in an EditableText with the caret of 2 that Flutter has.

import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart';
import 'text_stage.dart';

/// The padding of both fields at each side.
const padding = 16.0;

/// Each caret below stands between two spaces, or at an end beside one, so no letter covers it.
final texts = <String, String>{
  'from left to right': ' ${'xyz  ' * 20}',
  'from right to left': ' ${'שלום  ' * 16}',
  'of both kinds': ' ${'xyz  שלום  ' * 9}',
};

typedef Drawn = Widget Function(String value, FocusNode focus, double width);

Widget _input(String value, FocusNode focus, double width) => SizedBox(
  width: width,
  child: PmInput(label: 'Name', value: value, focusNode: focus),
);
Widget _textarea(String value, FocusNode focus, double width) => SizedBox(
  width: width,
  child: PmTextarea(label: 'Name', value: value, focusNode: focus, maxRows: 2),
);

const kinds = {'Input': _input, 'Textarea': _textarea};

extension on WidgetTester {
  RenderEditable get text => editable.renderEditable;

  /// As a user with this screen has it.
  void look(double ratio) {
    view
      ..devicePixelRatio = ratio
      ..physicalSize = const Size(800, 600) * ratio;
  }

  /// Puts the caret there. The text has scrolled to it by then, and it has not blinked yet.
  Future<void> put(int offset) async {
    editable.userUpdateTextEditingValue(
      editable.textEditingValue.copyWith(
        selection: TextSelection.collapsed(offset: offset),
      ),
      SelectionChangedCause.keyboard,
    );
    await pump();
    await pump();
    await pump(ms160);
  }

  /// Where every tenth letter stands in the window, and how far the text has scrolled.
  List<Object> get places {
    final start = text.localToGlobal(Offset.zero);
    final length = editable.textEditingValue.text.length;
    return [
      text.offset.pixels,
      for (var at = 0; at < length; at += 10)
        for (final box in text.getBoxesForSelection(
          TextSelection(baseOffset: at, extentOffset: at + 1),
        ))
          box.toRect().shift(start),
    ];
  }
}

void main() {
  /// Where a caret stands: at both ends, and between some of the words.
  List<int> caretsIn(String value) => [
    value.length,
    0,
    for (final Match(:start) in '  '.allMatches(value).take(5)) start + 1,
    value.length,
    0,
  ];

  for (final MapEntry(key: kind, value: draw) in kinds.entries) {
    for (final MapEntry(key: how, :value) in texts.entries) {
      for (final direction in TextDirection.values) {
        testWidgets(
          '$kind: every letter of a text $how stands as beside a caret of 2 '
          'on a page ${direction.name}',
          (tester) async {
            addTearDown(tester.view.reset);
            for (final ratio in [1.0, 1.5, 2.0, 2.6, 3.0]) {
              tester.look(ratio);
              final carets = caretsIn(value);

              /// The places after each step, in a field that gets the focus, gets narrower and gets wider.
              Future<List<Object>> walk(
                Widget Function(FocusNode focus, double width) field,
              ) async {
                await tester.pumpWidget(const SizedBox());
                final focus = FocusNode();
                addTearDown(focus.dispose);
                final all = <Object>[];
                for (final width in [232.0, 201.0, 104.4, 202.1]) {
                  await tester.pumpWidget(
                    page(field(focus, width), direction: direction),
                  );
                  if (!focus.hasFocus) {
                    all.add(tester.places);
                    focus.requestFocus();
                  }
                  await tester.pumpAndSettle();
                  all.add((width, tester.places));
                  for (final at in carets) {
                    await tester.put(at);
                    all.add((width, at, tester.places));
                  }
                }
                return all;
              }

              late EditableText shown;
              final ours = await walk((focus, width) {
                return Builder(builder: (_) => draw(value, focus, width));
              });
              shown = tester.widget(find.byType(EditableText));
              final area = kind == 'Textarea';
              final text = TextEditingController(text: value);
              addTearDown(text.dispose);
              final flutters = await walk(
                (focus, width) => SizedBox(
                  width: width - 2 * padding,
                  child: Align(
                    alignment: AlignmentDirectional.centerStart,
                    heightFactor: 1,
                    child: EditableText(
                      controller: text,
                      focusNode: focus,
                      style: shown.style,
                      cursorColor: light.foreground,
                      backgroundCursorColor: light.foreground,
                      selectionHeightStyle: shown.selectionHeightStyle,
                      forceLine: area,
                      minLines: shown.minLines,
                      maxLines: shown.maxLines,
                    ),
                  ),
                ),
              );
              // The two stand at different heights, because one has a frame.
              expect(ours.length, flutters.length);
              for (final (at, one) in ours.indexed) {
                expect('$one', '${flutters[at]}', reason: 'at $ratio, $at');
              }
            }
          },
        );
      }
    }
  }

  for (final MapEntry(key: kind, value: draw) in kinds.entries) {
    for (final MapEntry(key: how, :value) in texts.entries) {
      for (final direction in TextDirection.values) {
        testWidgets('$kind: all of the caret is drawn in a text $how on a page '
            '${direction.name}', (tester) async {
          addTearDown(tester.view.reset);
          int rgba(Color color) =>
              (color.toARGB32() << 8 & 0xffffff00) | color.toARGB32() >>> 24;
          final (ink, ground) = (
            rgba(light.foreground),
            rgba(light.background),
          );

          /// How much of a pixel is ink.
          double share(int color) =>
              ((color >> 8 & 0xff) - (ground >> 8 & 0xff)) /
              ((ink >> 8 & 0xff) - (ground >> 8 & 0xff));

          for (final ratio in [1.0, 1.5, 2.0, 2.6, 3.0]) {
            var free = 0;
            tester.look(ratio);
            await tester.pumpWidget(const SizedBox());
            final focus = FocusNode();
            addTearDown(focus.dispose);
            for (final width in [232.0, 201.0, 104.4, 202.1]) {
              await tester.pumpWidget(
                page(draw(value, focus, width), direction: direction),
              );
              focus.requestFocus();
              await tester.pumpAndSettle();
              // Only a caret that moves blinks from the start.
              await tester.put(1);
              for (final at in caretsIn(value)) {
                await tester.put(at);
                expect(tester.editable.cursorCurrentlyVisible, isTrue);
                final editable = tester.text;
                final place = editable
                    .getLocalRectForCaret(TextPosition(offset: at))
                    .shift(editable.localToGlobal(Offset.zero));
                final screen = tester.renderObject<RenderRepaintBoundary>(
                  find.byType(RepaintBoundary).first,
                );
                Future<List<double>> row() async {
                  final (width, bytes) = (await tester.runAsync(() async {
                    final image = await screen.toImage(pixelRatio: ratio);
                    final bytes = await image.toByteData(
                      format: ui.ImageByteFormat.rawRgba,
                    );
                    final width = image.width;
                    image.dispose();
                    return (width, bytes!);
                  }))!;
                  final row = (place.center.dy * ratio).floor() * width;
                  return [
                    for (
                      var x = ((place.left - 3) * ratio).floor();
                      x < (place.right + 3) * ratio;
                      x++
                    )
                      share(bytes.getUint32((row + x) * 4)),
                  ];
                }

                final shown = await row();
                // It blinks, and what stands there without it is no part of it.
                await tester.pump(const Duration(milliseconds: 500));
                expect(tester.editable.cursorCurrentlyVisible, isFalse);
                final without = await row();
                final pixels = [
                  for (final (at, one) in without.indexed) shown[at] - one,
                ];
                final reason = 'at $ratio, $width wide, caret $at: $pixels';
                // It begins on a whole pixel.
                final first = pixels.indexWhere((one) => one > 0.02);
                expect(first, isNot(-1), reason: reason);
                expect(shown[first], closeTo(1, 0.02), reason: reason);
                // The end of a line leaves no room to some of the spaces, and the caret lies on a letter there.
                final its = without.skip(first).take(ratio.ceil());
                if (its.any((one) => one > 0.02)) continue;
                free++;
                expect(
                  pixels.fold(0.0, (sum, one) => sum + one),
                  closeTo(ratio, 0.05),
                  reason: reason,
                );
              }
            }
            // Four widths with nine carets each.
            expect(free, greaterThan(24), reason: 'at $ratio');
          }
        });
      }
    }
  }

  testWidgets('it begins at the edge of a letter, and ends there from right to '
      'left', (tester) async {
    for (final (value, direction, isLeft) in [
      (' xyz ', TextDirection.ltr, false),
      (' שלום ', TextDirection.rtl, true),
    ]) {
      await tester.pumpWidget(const SizedBox());
      final focus = FocusNode();
      addTearDown(focus.dispose);
      // It is as wide as its room, so there is some of it behind the last letter.
      await tester.pumpWidget(
        page(_textarea(value, focus, 232), direction: direction),
      );
      focus.requestFocus();
      await tester.pumpAndSettle();
      await tester.put(2);
      for (final at in [0, value.length]) {
        await tester.put(at);
        final shown = await shownBy(tester);
        final end = at == 0 ? 0 : at - 1;
        final letter = tester.text
            .getBoxesForSelection(
              TextSelection(baseOffset: end, extentOffset: end + 1),
            )
            .single
            .toRect()
            .shift(tester.text.localToGlobal(Offset.zero));
        final edge = (at == 0) == isLeft ? letter.right : letter.left;
        final row = letter.center.dy;
        expect(
          [
            for (final x in [-2, -1, 0, 1])
              shown.at(Offset(edge + x + 0.5, row)) == light.foreground,
          ],
          [false, isLeft, !isLeft, false],
          reason: '$direction, $at',
        );
      }
    }
  });

  testWidgets('a caret that the user has scrolled away is not drawn', (
    tester,
  ) async {
    final value = ' xyz' * 25;
    final focus = FocusNode();
    addTearDown(focus.dispose);
    await tester.pumpWidget(page(_input(value, focus, 232)));
    focus.requestFocus();
    await tester.pumpAndSettle();
    await tester.put(1);
    final frame = tester.getRect(find.byType(PmInput));
    Future<Set<Color>> beside() async {
      final shown = await shownBy(tester);
      return shown.within(
        Rect.fromLTWH(frame.left + 6, frame.center.dy - 8, 9, 16),
      );
    }

    tester.text.offset.jumpTo(20);
    await tester.pump();
    expect(await beside(), {light.background});
  });

  testWidgets(
    'on an iPhone the caret that follows a finger is there, and the one of the '
    'text again after it',
    (tester) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await tester.pumpWidget(page(_input('abc       def', focus, 232)));
      focus.requestFocus();
      await tester.pumpAndSettle();
      Future<Set<Color>> between() async {
        await tester.put(4);
        final shown = await shownBy(tester);
        final start = tester.text.localToGlobal(Offset.zero);
        // The first of the spaces behind three letters.
        return shown.within(
          Rect.fromLTWH(start.dx + 43, start.dy + 3, 26, line - 6),
        );
      }

      expect(await between(), {light.background, light.foreground});
      tester.editable.updateFloatingCursor(
        RawFloatingCursorPoint(
          state: FloatingCursorDragState.Start,
          offset: Offset.zero,
        ),
      );
      await tester.pump();
      expect(tester.text.floatingCursorOn, isTrue);
      tester.editable.updateFloatingCursor(
        RawFloatingCursorPoint(
          state: FloatingCursorDragState.Update,
          offset: const Offset(40, 0),
        ),
      );
      await tester.pump();
      await tester.pump();
      // Flutter draws it there, and the one of the kit has gone.
      final shown = await shownBy(tester);
      final start = tester.text.localToGlobal(Offset.zero);
      Set<Color> at(double left) => shown.within(
        Rect.fromLTWH(start.dx + left, start.dy + 3, 26, line - 6),
      );
      expect(at(43), {light.background});
      expect(at(84), hasLength(greaterThan(1)));
      tester.editable.updateFloatingCursor(
        RawFloatingCursorPoint(state: FloatingCursorDragState.End),
      );
      await tester.pumpAndSettle();
      expect(tester.text.floatingCursorOn, isFalse);
      expect(await between(), {light.background, light.foreground});
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );
}
