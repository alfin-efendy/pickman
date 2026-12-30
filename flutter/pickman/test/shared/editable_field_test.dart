// What an Input and a Textarea do alike: the states of their frame, the text that belongs to the application,
// and what they do with a finger, a mouse and a keyboard.

import 'dart:ui' show Tristate;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import 'stage.dart';
import 'text_stage.dart';

/// Makes one of the two with the options that they share.
typedef Make = Widget Function({
  String? label,
  String value,
  ValueChanged<String>? onValueChange,
  String? placeholder,
  bool readOnly,
  bool invalid,
  bool disabled,
  FocusNode? focusNode,
});

/// Where the frame stands at the seven moments of its movement, one every 75 ms.
const way = [0.0, -6.0, 6.0, -4.0, 4.0, -2.0, 0.0];

void main() {
  _both('PmInput', find.byType(PmInput), PmInput.new);
  _both('PmTextarea', find.byType(PmTextarea), PmTextarea.new);
}

void _both(String component, Finder control, Make make) => group(component, () {
  /// The field with a text that the application holds.
  Widget writing({
    String start = '',
    String? Function(String value)? takes,
    String? label = 'Name',
    bool readOnly = false,
    bool disabled = false,
    FocusNode? focusNode,
  }) {
    Widget field(String value, ValueChanged<String> onValueChange) => make(
      label: label,
      value: value,
      onValueChange: onValueChange,
      readOnly: readOnly,
      disabled: disabled,
      focusNode: focusNode,
    );
    return takes == null
        ? Writing(field, start: start)
        : Writing(field, start: start, takes: takes);
  }

  Widget still({bool invalid = false, bool reduced = false}) => page(
    make(label: 'Name', invalid: invalid),
    reduced: reduced,
  );

  group('its frame', () {
    final Frame rest = (line: (color: light.border, width: 1.0), ring: null);

    testWidgets('has the look of each state', (tester) async {
      await tester.pumpWidget(still());
      expect(frameOf(control), rest);

      final mouse = await hoverOver(tester, tester.getCenter(control));
      await tester.pumpAndSettle();
      expect(frameOf(control), (
        line: (color: light.borderStrong, width: 1.0),
        ring: null,
      ));
      await mouse.moveTo(Offset.zero);
      await tester.pumpAndSettle();
      expect(frameOf(control), rest);

      // A click shows the focus line too.
      await tester.tap(control);
      await tester.pumpAndSettle();
      expect(frameOf(control), (
        line: (color: light.ring, width: 2.0),
        ring: null,
      ));

      await tester.pumpWidget(still(invalid: true));
      await tester.pumpAndSettle();
      expect(frameOf(control), (
        line: (color: light.destructiveOutline, width: 2.0),
        ring: light.destructiveTintHover,
      ));

      FocusManager.instance.primaryFocus!.unfocus();
      await tester.pumpAndSettle();
      expect(frameOf(control), (
        line: (color: light.destructiveOutline, width: 1.0),
        ring: light.destructiveTintHover,
      ));
    });

    testWidgets('shows the focus line after a key', (tester) async {
      await tester.pumpWidget(still());
      await tab(tester);
      await tester.pumpAndSettle();
      expect(frameOf(control).line, (color: light.ring, width: 2.0));
    });

    testWidgets('fades its line and its ring in 160 ms', (tester) async {
      await tester.pumpWidget(still());
      await tester.pumpWidget(still(invalid: true));
      await tester.pump(ms80);
      final half = frameOf(control);
      expect(half.line.color, isNot(light.border));
      expect(half.line.color, isNot(light.destructiveOutline));
      expect(half.ring!.a, greaterThan(0));
      expect(half.ring!.a, lessThan(light.destructiveTintHover.a));
      await tester.pump(ms80);
      final end = frameOf(control);
      expect(end.line.color, light.destructiveOutline);
      expect(end.ring, light.destructiveTintHover);

      await tester.pumpWidget(still());
      await tester.pump(ms80);
      expect(frameOf(control).ring!.a, greaterThan(0));
      await tester.pump(ms80);
      expect(frameOf(control), rest);
    });

    testWidgets('takes the colours of another mode at once', (tester) async {
      Widget show(PmMode mode) =>
          page(make(label: 'Name', invalid: true), mode: mode);
      await tester.pumpWidget(show(PmMode.light));
      await tester.pumpWidget(show(PmMode.dark));
      final frame = frameOf(control);
      expect(frame.line.color, PmColors.dark.destructiveOutline);
      expect(frame.ring, PmColors.dark.destructiveTintHover);
    });

    testWidgets('shows nothing under the pointer while it is disabled', (
      tester,
    ) async {
      await tester.pumpWidget(page(make(label: 'Name', disabled: true)));
      await hoverOver(tester, tester.getCenter(control));
      await tester.pumpAndSettle();
      expect(frameOf(control), rest);
    });
  });

  group('an error', () {
    /// That it moves now, from the start of its way to the end.
    Future<void> expectMoves(WidgetTester tester, double Function() x) async {
      for (final (index, place) in way.indexed) {
        if (index > 0) await tester.pump(const Duration(milliseconds: 75));
        expect(x(), closeTo(place, 0.01), reason: 'after ${index * 75} ms');
      }
      await tester.pump(ms16);
      expect(tester.hasRunningAnimations, isFalse);
    }

    /// That it stands still for as long as it would move.
    Future<void> expectStill(WidgetTester tester, double Function() x) async {
      for (var moment = 0; moment < 30; moment++) {
        expect(x(), 0);
        await tester.pump(ms16);
      }
    }

    testWidgets('that appears moves it sideways, evenly in 450 ms', (
      tester,
    ) async {
      await tester.pumpWidget(still());
      final x = moveOf(tester);
      await tester.pumpWidget(still(invalid: true));
      await expectMoves(tester, x);
      // It goes and comes back.
      await tester.pumpWidget(still());
      await expectStill(tester, x);
      await tester.pumpWidget(still(invalid: true));
      await expectMoves(tester, x);
    });

    testWidgets('goes the straight way between two places', (tester) async {
      await tester.pumpWidget(still());
      final x = moveOf(tester);
      await tester.pumpWidget(still(invalid: true));
      await tester.pump(const Duration(microseconds: 112500));
      expect(x(), closeTo(0, 0.01));
      await tester.pump(const Duration(microseconds: 18750));
      expect(x(), closeTo(3, 0.01));
    });

    testWidgets('that is there from the start leaves it where it is', (
      tester,
    ) async {
      await tester.pumpWidget(still(invalid: true));
      expect(frameOf(control).ring, light.destructiveTintHover);
      await expectStill(tester, moveOf(tester));
    });

    testWidgets('that comes back on the way moves it from the start', (
      tester,
    ) async {
      await tester.pumpWidget(still());
      final x = moveOf(tester);
      await tester.pumpWidget(still(invalid: true));
      await tester.pump(const Duration(milliseconds: 75));
      expect(x(), closeTo(-6, 0.01));
      await tester.pumpWidget(still());
      await tester.pumpWidget(still(invalid: true));
      await expectMoves(tester, x);
    });

    testWidgets('leaves it where it is under reduced motion', (tester) async {
      await tester.pumpWidget(still(reduced: true));
      final x = moveOf(tester);
      await tester.pumpWidget(still(invalid: true, reduced: true));
      await expectStill(tester, x);
      expect(frameOf(control).ring, light.destructiveTintHover);
    });

    Widget inField(String? error, {bool invalid = false}) => page(
      FieldScope(
        label: 'Name',
        error: error,
        child: make(invalid: invalid),
      ),
    );

    testWidgets('of a Field moves it, and another text of it does not', (
      tester,
    ) async {
      await tester.pumpWidget(inField(null));
      final x = moveOf(tester);
      await tester.pumpWidget(inField('Enter a name.'));
      await expectMoves(tester, x);
      await tester.pumpWidget(inField('Enter a shorter name.'));
      await expectStill(tester, x);
    });

    testWidgets('of a Field that takes over from its own moves it once', (
      tester,
    ) async {
      await tester.pumpWidget(inField(null));
      final x = moveOf(tester);
      await tester.pumpWidget(inField(null, invalid: true));
      await expectMoves(tester, x);
      await tester.pumpWidget(inField('Enter a name.'));
      await expectStill(tester, x);
    });
  });

  group('its value', () {
    testWidgets('is told once for each letter, cut, paste and undo', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing()));
      final clip = tester.clipboard();
      final told = tester.writing.told;
      await tester.tap(control);
      await tester.pump(kDoubleTapTimeout);
      await tester.write('k');
      await tester.write('ke');
      expect(told, ['k', 'ke']);
      // The history takes a text after half a second.
      await tester.pump(const Duration(seconds: 1));
      told.clear();

      const ctrl = LogicalKeyboardKey.controlLeft;
      await tester.strike(LogicalKeyboardKey.keyA, holding: ctrl);
      await tester.strike(LogicalKeyboardKey.keyX, holding: ctrl);
      expect(told, ['']);
      expect(clip.text, 'ke');
      await tester.pump(const Duration(seconds: 1));
      await tester.strike(LogicalKeyboardKey.keyV, holding: ctrl);
      expect(told, ['', 'ke']);
      await tester.pump(const Duration(seconds: 1));
      await tester.strike(LogicalKeyboardKey.backspace);
      expect(told, ['', 'ke', 'k']);
      await tester.pump(const Duration(seconds: 1));
      await tester.strike(LogicalKeyboardKey.keyZ, holding: ctrl);
      expect(told, ['', 'ke', 'k', 'ke']);
      expect(tester.shown.text, 'ke');
    });

    testWidgets('that the application sets while the user types is shown', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing()));
      await tester.tap(control);
      await tester.pump();
      await tester.write('hello');
      tester.editable.userUpdateTextEditingValue(
        tester.shown.copyWith(
          selection: const TextSelection.collapsed(offset: 3),
        ),
        SelectionChangedCause.keyboard,
      );
      tester.writing.told.clear();

      tester.writing.set('goodbye');
      await tester.pump();
      expect(tester.shown.text, 'goodbye');
      expect(tester.shown.selection.extentOffset, 3);
      // The keyboard of the system knows it too, or the next letter would bring the old text back.
      expect(tester.testTextInput.editingState!['text'], 'goodbye');
      tester.writing.set('by');
      await tester.pump();
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 2));
      await tester.pumpAndSettle();
      expect(tester.writing.told, isEmpty);
    });

    testWidgets('that is another one never has the caret inside a letter', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing(start: 'abcdef')));
      tester.clipboard('x');
      await tester.tap(control);
      await tester.pump(kDoubleTapTimeout);
      const smile = '\u{1F642}';
      const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
      for (final (value, before, after) in [
        // Two code units, and the caret would stand between them.
        ('${smile}bc', (1, 1), (0, 0)),
        // A letter with its accent, and one of eight code units.
        ('ne\u0301e', (2, 2), (1, 1)),
        ('a${family}b', (1, 4), (1, 1)),
        ('a${family}b', (6, 0), (1, 0)),
        // Behind such a letter it stays.
        ('${smile}bc', (2, 3), (2, 3)),
        // And it goes to the end of a text that is shorter.
        ('a$smile', (5, 6), (3, 3)),
      ]) {
        tester.writing.set('abcdef');
        await tester.pump();
        tester.editable.userUpdateTextEditingValue(
          tester.shown.copyWith(
            selection: TextSelection(
              baseOffset: before.$1,
              extentOffset: before.$2,
            ),
          ),
          SelectionChangedCause.keyboard,
        );
        tester.writing.set(value);
        await tester.pump();
        final TextSelection(:baseOffset, :extentOffset) =
            tester.shown.selection;
        expect((baseOffset, extentOffset), after, reason: '$before in $value');
      }
    });

    testWidgets('that is another one takes the next letter beside a letter', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing(start: 'abc')));
      tester.clipboard('x');
      await tester.tapAt(tester.letterAt(1));
      await tester.pump(kDoubleTapTimeout);
      expect(tester.shown.selection.extentOffset, 1);
      tester.writing.set('\u{1F642}bc');
      await tester.pump();
      await tester.strike(
        LogicalKeyboardKey.keyV,
        holding: LogicalKeyboardKey.controlLeft,
      );
      expect(tester.takeException(), isNull);
      expect(tester.writing.told, ['x\u{1F642}bc']);
    });

    testWidgets('that is the same leaves a composition whole', (tester) async {
      await tester.pumpWidget(page(writing()));
      await tester.tap(control);
      await tester.pump();
      const inWork = TextRange(start: 0, end: 2);
      await tester.write('かな', composing: inWork);
      expect(tester.writing.value, 'かな');
      tester.writing.set('かな');
      await tester.pumpAndSettle();
      expect(tester.shown.composing, inWork);
    });

    testWidgets('comes back when the application does not take a change', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing(start: 'abc', takes: (_) => null)));
      await tester.tap(control);
      await tester.pump();
      await tester.write('abcd');
      expect(tester.writing.told, ['abcd']);
      expect(tester.shown.text, 'abc');
      expect(tester.testTextInput.editingState!['text'], 'abc');
      await tester.write('abce');
      expect(tester.writing.told, ['abcd', 'abce']);
      expect(tester.shown.text, 'abc');
    });

    testWidgets('is what the application makes of a change', (tester) async {
      await tester.pumpWidget(
        page(writing(takes: (text) => text.replaceAll(RegExp('[^0-9]'), ''))),
      );
      await tester.tap(control);
      await tester.pump();
      await tester.write('1a');
      expect(tester.shown.text, '1');
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 1));
    });
  });

  group('read only', () {
    testWidgets('its caret moves, its text is copied and nothing changes', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing(start: 'one two', readOnly: true)));
      final clip = tester.clipboard('other');
      await tester.tapAt(tester.letterAt(2));
      await tester.pump(kDoubleTapTimeout);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 2));
      expect(tester.editable.cursorCurrentlyVisible, isTrue);
      expect(tester.testTextInput.isVisible, isFalse);
      expect(frameOf(control).line.width, 2);
      await tester.strike(LogicalKeyboardKey.arrowRight);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 3));

      const ctrl = LogicalKeyboardKey.controlLeft;
      await tester.strike(LogicalKeyboardKey.keyA, holding: ctrl);
      expect(tester.selected, 'one two');
      await tester.strike(LogicalKeyboardKey.keyC, holding: ctrl);
      expect(clip.text, 'one two');
      clip.text = 'other';
      await tester.strike(LogicalKeyboardKey.keyX, holding: ctrl);
      await tester.strike(LogicalKeyboardKey.keyV, holding: ctrl);
      await tester.strike(LogicalKeyboardKey.backspace);
      await tester.strike(LogicalKeyboardKey.delete);
      await tester.strike(LogicalKeyboardKey.keyZ, holding: ctrl);
      await tester.pumpAndSettle();
      expect(tester.shown.text, 'one two');
      expect(tester.writing.told, isEmpty);
    });

    // Only an iPhone also asks the history itself.
    bool isIPhone() => defaultTargetPlatform == TargetPlatform.iOS;

    /// What the keys for undo, redo and the exchange of two letters do, and undo as an iPhone asks for it.
    Future<void> edit(WidgetTester tester) async {
      Actions.invoke(
        tester.editable.widget.focusNode.context!,
        const UndoTextIntent(SelectionChangedCause.keyboard),
      );
      if (isIPhone()) await tester.phoneUndo('undo');
      Actions.invoke(
        tester.editable.widget.focusNode.context!,
        const RedoTextIntent(SelectionChangedCause.keyboard),
      );
      if (isIPhone()) await tester.phoneUndo('redo');
      Actions.invoke(
        tester.editable.widget.focusNode.context!,
        const TransposeCharactersIntent(),
      );
      await tester.pump();
    }

    // The history takes a text after half a second.
    const historyTime = Duration(seconds: 1);

    testWidgets('undo brings no text back that the application replaced', (
      tester,
    ) async {
      await tester.pumpWidget(page(writing(start: 'old', readOnly: true)));
      await tester.tap(control);
      await tester.pump(historyTime);
      tester.writing.set('fresh');
      await tester.pump(historyTime);
      await edit(tester);
      expect(tester.shown.text, 'fresh');
      expect(tester.writing.told, isEmpty);
    }, variant: TargetPlatformVariant.all());

    testWidgets(
      'an iPhone cannot undo between a focus change and the next frame',
      (tester) async {
        final next = FocusNode();
        addTearDown(next.dispose);
        await tester.pumpWidget(page(writing(start: 'old')));
        await tester.tap(control);
        await tester.pumpAndSettle();
        await tester.pump(historyTime);
        await tester.write('fresh');
        await tester.pump(historyTime);
        tester.writing.told.clear();

        await tester.pumpWidget(page(writing(focusNode: next, readOnly: true)));
        expect(next.hasFocus, isTrue);
        await tester.phoneUndo('undo');
        expect(tester.writing.told, isEmpty);
        next.unfocus();
        await tester.pumpAndSettle();
        next.requestFocus();
        await tester.pump();
        expect(next.hasFocus, isTrue);
        await tester.phoneUndo('undo');
        expect(tester.writing.told, isEmpty);
        expect(tester.shown.text, 'fresh');
        await tester.pumpWidget(page(writing(focusNode: next)));
        await tester.phoneUndo('undo');
        expect(tester.writing.told, ['old']);
      },
      variant: TargetPlatformVariant.only(TargetPlatform.iOS),
    );

    testWidgets('an iPhone loses the history when the new node is disabled', (
      tester,
    ) async {
      final next = FocusNode();
      addTearDown(next.dispose);
      final told = tester.toldOfUndo();
      await tester.pumpWidget(page(writing(start: 'old')));
      await tester.tap(control);
      await tester.pumpAndSettle();
      await tester.pump(historyTime);
      await tester.write('fresh');
      await tester.pump(historyTime);
      expect(told.last, {'canUndo': true, 'canRedo': false});
      await tester.pumpWidget(page(writing(focusNode: next, disabled: true)));
      await tester.pumpAndSettle();
      expect(next.hasFocus, isFalse);
      expect(UndoManager.client, isNull);
      expect(told.last, {'canUndo': false, 'canRedo': false});
    }, variant: TargetPlatformVariant.only(TargetPlatform.iOS));

    testWidgets('undo waits until the text may be changed again', (
      tester,
    ) async {
      final told = tester.toldOfUndo();
      await tester.pumpWidget(page(writing(start: 'a')));
      await tester.tap(control);
      await tester.pump(historyTime);
      await tester.write('abc');
      await tester.pump(historyTime);
      if (isIPhone()) {
        expect(told.last, {'canUndo': true, 'canRedo': false});
      }
      tester.writing.told.clear();

      await tester.pumpWidget(page(writing(start: 'a', readOnly: true)));
      await tester.pump(historyTime);
      await edit(tester);
      expect(tester.shown.text, 'abc');
      expect(tester.writing.told, isEmpty);
      if (isIPhone()) {
        // An iPhone offers it no more.
        expect(told.last, {'canUndo': false, 'canRedo': false});
      }

      await tester.pumpWidget(page(writing(start: 'a')));
      await tester.pump(historyTime);
      if (isIPhone()) {
        expect(told.last, {'canUndo': true, 'canRedo': false});
      }
      isIPhone()
          ? await tester.phoneUndo('undo')
          : await tester.strike(
              LogicalKeyboardKey.keyZ,
              holding: defaultTargetPlatform == TargetPlatform.macOS
                  ? LogicalKeyboardKey.metaLeft
                  : LogicalKeyboardKey.controlLeft,
            );
      expect(tester.writing.told, ['a']);
      expect(tester.shown.text, 'a');
    }, variant: TargetPlatformVariant.all());
  });

  group('selecting', () {
    const text = 'Alfina Kusumawardhani';

    /// In a frame that is wide enough for one line of the letters of a test.
    Widget wide({bool readOnly = false}) => page(
      SizedBox(
        width: 500,
        child: writing(start: text, readOnly: readOnly),
      ),
    );

    testWidgets('a tap puts the caret where the finger was', (tester) async {
      await tester.pumpWidget(wide());
      await tester.tapAt(tester.letterAt(4.2));
      await tester.pump(kDoubleTapTimeout);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 4));
      final shown = await shownBy(tester);
      final caret = Rect.fromCenter(
        center: tester.letterAt(4),
        width: 6,
        height: line,
      );
      // Above the letters, only the caret is there.
      expect(
        shown.within(Rect.fromLTWH(caret.left, caret.top + 1, 6, 2)),
        contains(light.foreground),
      );
      expect(
        tester.editable.renderEditable.cursorColor!.withAlpha(255),
        light.foreground,
      );
    });

    testWidgets('a tap on the padding reaches the text', (tester) async {
      await tester.pumpWidget(wide());
      await tester.tapAt(
        tester.getTopLeft(control) +
            Offset(6, tester.getSize(control).height / 2),
      );
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
    });

    testWidgets('a selected text lies on the colour of a selection', (
      tester,
    ) async {
      await tester.pumpWidget(wide());
      await tester.tapAt(tester.letterAt(2.5));
      await tester.pump(ms50);
      await tester.tapAt(tester.letterAt(2.5));
      await tester.pumpAndSettle();
      expect(tester.selected, 'Alfina');
      final shown = await shownBy(tester);
      final ground = isSameColorAs(
        Color.alphaBlend(light.selection, light.background),
        threshold: 2 / 255,
      );
      // The space above a letter that is selected, and above one that is not.
      expect(shown.at(tester.letterAt(2.5) - const Offset(0, 9)), ground);
      expect(
        shown.at(tester.letterAt(8.5) - const Offset(0, 9)),
        light.background,
      );
      FocusManager.instance.primaryFocus!.unfocus();
      await tester.pumpAndSettle();
      expect(
        (await shownBy(tester)).at(tester.letterAt(2.5) - const Offset(0, 9)),
        light.background,
      );
    });

    testWidgets('three taps select all of a line', (tester) async {
      await tester.pumpWidget(wide());
      for (var tap = 0; tap < 3; tap++) {
        await tester.tapAt(tester.letterAt(2.5));
        await tester.pump(ms50);
      }
      await tester.pumpAndSettle();
      expect(tester.selected, text);
    });

    for (final hasFocus in [false, true]) {
      final how = hasFocus ? 'with the focus' : 'without the focus';

      /// The field, with the caret at its end when it has the focus.
      Future<void> begin(WidgetTester tester, {bool readOnly = false}) async {
        await tester.pumpWidget(wide(readOnly: readOnly));
        if (!hasFocus) return;
        await tester.tapAt(tester.letterAt(text.length + 2));
        await tester.pump(const Duration(seconds: 1));
        expect(
          tester.shown.selection.extentOffset,
          text.length,
          reason: 'the start',
        );
      }

      testWidgets('a tap puts the caret at the finger, $how', (tester) async {
        await begin(tester);
        // In the middle of both words, where an iPhone would go to the end of one, and at an edge.
        for (final offset in [2, 5, 7, 12, 0]) {
          await tester.tapAt(tester.letterAt(offset + 0.2));
          await tester.pump(kDoubleTapTimeout);
          final TextSelection(:baseOffset, :extentOffset) =
              tester.shown.selection;
          expect((baseOffset, extentOffset), (offset, offset));
          if (!hasFocus) {
            FocusManager.instance.primaryFocus!.unfocus();
            await tester.pump();
          }
        }
        expect(find.byType(CompositedTransformFollower), findsNothing);
      }, variant: TargetPlatformVariant.all());

      for (final readOnly in [false, true]) {
        testWidgets(
          'a long press selects a word, without handles and without a toolbar, '
          '$how${readOnly ? ' and read only' : ''}',
          (tester) async {
            await begin(tester, readOnly: readOnly);
            await tester.longPressAt(tester.letterAt(9.5));
            await tester.pumpAndSettle();
            expect(tester.selected, 'Kusumawardhani');
            expect(find.byType(CompositedTransformFollower), findsNothing);
            await tester.pump(kDoubleTapTimeout);
            await tester.longPressAt(tester.letterAt(2.5));
            await tester.pumpAndSettle();
            expect(tester.selected, 'Alfina');
          },
          variant: TargetPlatformVariant.all(),
        );
      }

      testWidgets('a long press that moves selects word by word, $how', (
        tester,
      ) async {
        await begin(tester);
        final finger = await tester.startGesture(tester.letterAt(2.5));
        await tester.pump(kLongPressTimeout + ms50);
        expect(tester.selected, 'Alfina');
        await finger.moveTo(tester.letterAt(9.5));
        await tester.pump();
        expect(tester.selected, text);
        await finger.moveTo(tester.letterAt(3.5));
        await tester.pump();
        expect(tester.selected, 'Alfina');
        await finger.up();
        await tester.pumpAndSettle();
        expect(tester.selected, 'Alfina');
        // No second caret stays behind, as an iPhone shows it under a finger.
        expect(tester.editable.renderEditable.floatingCursorOn, isFalse);
      }, variant: TargetPlatformVariant.all());
    }

    testWidgets('a long press keeps selecting words when read only ends', (
      tester,
    ) async {
      await tester.pumpWidget(wide(readOnly: true));
      await tester.tapAt(tester.letterAt(1));
      await tester.pumpAndSettle();
      await tester.pump(kDoubleTapTimeout);
      final finger = await tester.startGesture(tester.letterAt(9.5));
      await tester.pump(kLongPressTimeout + ms50);
      expect(tester.selected, 'Kusumawardhani');
      await tester.pumpWidget(wide());
      await finger.moveTo(tester.letterAt(2.5));
      await tester.pump();
      await finger.up();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(tester.selected, text);
      expect(tester.editable.renderEditable.floatingCursorOn, isFalse);
    }, variant: TargetPlatformVariant.all());

    testWidgets('a mouse selects by dragging', (tester) async {
      await tester.pumpWidget(wide());
      final mouse = await tester.startGesture(
        tester.letterAt(1),
        kind: PointerDeviceKind.mouse,
      );
      await mouse.moveTo(tester.letterAt(3));
      await mouse.moveTo(tester.letterAt(5));
      await mouse.up();
      await tester.pumpAndSettle();
      expect(tester.selected, 'lfin');
    }, variant: TargetPlatformVariant.all());

    testWidgets('the right button of a mouse breaks nothing', (tester) async {
      await tester.pumpWidget(wide());
      final mouse = await tester.startGesture(
        tester.letterAt(3),
        kind: PointerDeviceKind.mouse,
        buttons: kSecondaryButton,
      );
      await mouse.up();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.byType(CompositedTransformFollower), findsNothing);
      expect(tester.writing.told, isEmpty);
    }, variant: TargetPlatformVariant.all());
  });

  group('disabled', () {
    /// That nothing leads into the field.
    Future<void> expectShut(WidgetTester tester, FocusNode focus) async {
      await tester.tap(control, warnIfMissed: false);
      await tester.pump(ms50);
      await tester.tap(control, warnIfMissed: false);
      await tester.pumpAndSettle();
      await tester.longPress(control, warnIfMissed: false);
      await tester.pumpAndSettle();
      await tab(tester);
      focus.requestFocus();
      await tester.pump();
      expect(focus.hasFocus, isFalse);
      expect(tester.testTextInput.isVisible, isFalse);
      expect(tester.shown.selection.isValid, isFalse);
      expect(tester.editable.cursorCurrentlyVisible, isFalse);
    }

    testWidgets('it takes no focus and no selection by any way', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await tester.pumpWidget(
        page(
          Column(
            children: [
              PmLabel(text: 'Full name', control: focus),
              writing(start: 'Alfina', disabled: true, focusNode: focus),
            ],
          ),
        ),
      );
      await expectShut(tester, focus);
      await tester.tap(find.byType(PmLabel));
      await tester.pump();
      expect(focus.hasFocus, isFalse);
      final data = announcedAs(tester, 'Full name');
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      expect(data.hasAction(SemanticsAction.tap), isFalse);
      expect(data.hasAction(SemanticsAction.focus), isFalse);
      expect(data.hasAction(SemanticsAction.setText), isFalse);
      semantics.dispose();
    });

    testWidgets('it loses the focus when that happens while the user types', (
      tester,
    ) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      Widget show({required bool disabled}) =>
          page(make(label: 'Name', disabled: disabled, focusNode: focus));
      await tester.pumpWidget(show(disabled: false));
      await tester.tap(control);
      await tester.pump();
      expect(focus.hasFocus, isTrue);
      await tester.pumpWidget(show(disabled: true));
      await tester.pumpAndSettle();
      expect(focus.hasFocus, isFalse);
      expect(tester.testTextInput.hasAnyClients, isFalse);
      expect(frameOf(control).line, (color: light.border, width: 1.0));
      // And it can be used again.
      await tester.pumpWidget(show(disabled: false));
      await tester.pumpAndSettle();
      await tester.tap(control);
      await tester.pump();
      expect(focus.hasFocus, isTrue);
    });

    testWidgets('it keeps no selection from before, by itself or by a Field', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      Widget show({bool own = false, bool field = false}) => page(
        FieldScope(
          label: 'Name',
          disabled: field,
          child: make(value: 'abc', disabled: own),
        ),
      );
      const all = TextSelection(baseOffset: 0, extentOffset: 3);
      for (final (own, field) in [(true, false), (false, true)]) {
        for (final hasFocus in [true, false]) {
          await tester.pumpWidget(show());
          await tester.tap(control);
          await tester.pump(kDoubleTapTimeout);
          tester.editable.userUpdateTextEditingValue(
            tester.shown.copyWith(selection: all),
            SelectionChangedCause.keyboard,
          );
          await tester.pump();
          expect(announcedAs(tester, 'Name').textSelection, all);
          if (!hasFocus) {
            FocusManager.instance.primaryFocus!.unfocus();
            await tester.pumpAndSettle();
          }

          await tester.pumpWidget(show(own: own, field: field));
          await tester.pumpAndSettle();
          final data = announcedAs(tester, 'Name');
          expect(data.textSelection, isNull);
          expect(data.value, 'abc');
          for (final action in [
            SemanticsAction.setSelection,
            SemanticsAction.moveCursorBackwardByCharacter,
            SemanticsAction.moveCursorForwardByCharacter,
          ]) {
            expect(data.hasAction(action), isFalse, reason: '$action');
          }
          expect(tester.shown.selection.isValid, isFalse);

          // Nor does it come back with the focus.
          await tester.pumpWidget(show());
          await tester.pumpAndSettle();
          expect(announcedAs(tester, 'Name').textSelection, isNull);
          await tab(tester);
          expect(
            tester.shown.selection,
            const TextSelection.collapsed(offset: 3),
          );
          await tester.pumpWidget(const SizedBox.shrink());
        }
      }
      semantics.dispose();
    });

    testWidgets('it dims once, and not inside a Field that is disabled', (
      tester,
    ) async {
      await tester.pumpWidget(page(make(label: 'Name', disabled: true)));
      expect(dimsOf(tester, control), [PmOpacity.base.disabled]);
      await tester.pumpWidget(
        page(
          FieldScope(
            label: 'Name',
            disabled: true,
            child: make(disabled: true),
          ),
        ),
      );
      expect(dimsOf(tester, control), isEmpty);
    });
  });

  group('another focus node', () {
    late FocusNode one;
    late FocusNode other;
    setUp(() => (one, other) = (FocusNode(), FocusNode()));
    tearDown(() {
      one.dispose();
      other.dispose();
    });

    Widget show(FocusNode? node, {bool disabled = false}) =>
        page(writing(start: '12 34', focusNode: node, disabled: disabled));

    /// With the focus and a part of the text selected.
    Future<TextSelection> begin(WidgetTester tester, FocusNode? node) async {
      await tester.pumpWidget(show(node));
      await tester.tap(control);
      await tester.pump(kDoubleTapTimeout);
      const selection = TextSelection(baseOffset: 1, extentOffset: 4);
      tester.editable.userUpdateTextEditingValue(
        tester.shown.copyWith(selection: selection),
        SelectionChangedCause.keyboard,
      );
      await tester.pumpAndSettle();
      return selection;
    }

    testWidgets('takes the focus over, and all else stays', (tester) async {
      final selection = await begin(tester, one);
      final shown = frameOf(control);
      expect(shown.line, (color: light.ring, width: 2.0));
      tester.testTextInput.log.clear();
      await tester.pumpWidget(show(other));
      // Also in the frame in which it comes.
      expect(frameOf(control), shown);
      await tester.pump();
      expect(frameOf(control), shown);
      expect(other.hasPrimaryFocus, isTrue);
      expect(one.hasFocus, isFalse);
      expect(tester.shown.selection, selection);
      expect(tester.testTextInput.isVisible, isTrue);
      expect([
        for (final call in tester.testTextInput.log) call.method,
      ], isNot(contains('TextInput.hide')));
      await tester.write('5');
      expect(tester.writing.told, ['5']);

      // And it can be left as any other.
      other.unfocus();
      await tester.pumpAndSettle();
      expect(tester.testTextInput.hasAnyClients, isFalse);
      expect(frameOf(control).line, (color: light.border, width: 1.0));
    }, variant: TargetPlatformVariant.all());

    testWidgets('takes it over from the one of its own, and gives it back', (
      tester,
    ) async {
      final selection = await begin(tester, null);
      await tester.pumpWidget(show(other));
      await tester.pump();
      expect(other.hasPrimaryFocus, isTrue);
      expect(tester.shown.selection, selection);
      await tester.pumpWidget(show(null));
      await tester.pump();
      expect(other.hasFocus, isFalse);
      expect(tester.editable.widget.focusNode.hasPrimaryFocus, isTrue);
      expect(tester.shown.selection, selection);
    });

    testWidgets('takes it over from one that the application disposed', (
      tester,
    ) async {
      final gone = FocusNode();
      final selection = await begin(tester, gone);
      gone.dispose();
      await tester.pumpWidget(show(other));
      await tester.pump();
      expect(other.hasPrimaryFocus, isTrue);
      expect(tester.shown.selection, selection);
      expect(tester.testTextInput.hasAnyClients, isTrue);
    });

    testWidgets('of a field that is disabled with it ends its typing', (
      tester,
    ) async {
      await begin(tester, one);
      await tester.pumpWidget(show(other, disabled: true));
      await tester.pumpAndSettle();
      expect(other.hasFocus, isFalse);
      expect(tester.testTextInput.hasAnyClients, isFalse);
      expect(tester.testTextInput.isVisible, isFalse);
    }, variant: TargetPlatformVariant.all());

    testWidgets('ends typing if a parent excludes the new node from focus', (
      tester,
    ) async {
      Widget withParent(FocusNode node, {required bool allowsFocus}) => page(
        Focus(
          descendantsAreFocusable: allowsFocus,
          child: writing(focusNode: node),
        ),
      );
      await tester.pumpWidget(withParent(one, allowsFocus: true));
      await tester.tap(control);
      await tester.pump();
      await tester.write('abc', composing: const TextRange(start: 0, end: 3));
      expect(one.hasPrimaryFocus, isTrue);
      await tester.pumpWidget(withParent(other, allowsFocus: false));
      await tester.pumpAndSettle();
      expect(one.hasFocus, isFalse);
      expect(other.hasFocus, isFalse);
      expect(tester.testTextInput.hasAnyClients, isFalse);
      expect(tester.testTextInput.isVisible, isFalse);
      expect(tester.shown.composing, TextRange.empty);
      expect(tester.writing.told, ['abc']);
      await tester.pumpWidget(withParent(other, allowsFocus: true));
      await tester.tap(control);
      await tester.pump();
      expect(other.hasPrimaryFocus, isTrue);
      await tester.write('abcd');
      expect(tester.writing.told, ['abc', 'abcd']);
    }, variant: TargetPlatformVariant.all());

    testWidgets('without the focus leaves it where it is', (tester) async {
      final elsewhere = FocusNode();
      addTearDown(elsewhere.dispose);
      Widget beside(FocusNode node) => page(
        Column(
          children: [
            writing(start: '12 34', focusNode: node),
            PmButton(label: 'Save', focusNode: elsewhere),
          ],
        ),
      );
      await tester.pumpWidget(beside(one));
      elsewhere.requestFocus();
      await tester.pump();
      await tester.pumpWidget(beside(other));
      await tester.pump();
      expect(elsewhere.hasFocus, isTrue);
      expect(other.hasFocus, isFalse);
      expect(tester.testTextInput.log, isEmpty);
    });

    testWidgets('leaves nothing of the field behind when it goes', (
      tester,
    ) async {
      await begin(tester, one);
      final editable = tester.editable;
      await tester.pumpWidget(show(other));
      await tester.pump();
      await tester.pumpWidget(show(one));
      await tester.pump();
      await tester.pumpWidget(const SizedBox.shrink());
      // It would have been told of each change of the window for ever.
      expect(tester.binding.removeObserver(editable), isFalse);
    });
  });

  group('its placeholder', () {
    testWidgets('shows as long as the text is empty, also with the focus', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(
          Writing(
            (value, set) => make(
              label: 'Name',
              value: value,
              onValueChange: set,
              placeholder: 'Alfina',
            ),
          ),
        ),
      );
      final placeholder = find.text('Alfina');
      expect(placeholder, findsOneWidget);
      expect(
        tester.getTopLeft(placeholder),
        tester.getTopLeft(find.byType(EditableText)),
      );
      expect(
        (await shownBy(tester)).at(tester.letterAt(1.5)),
        light.mutedForeground,
      );
      await tester.tap(control);
      await tester.pump();
      expect(placeholder, findsOneWidget);
      await tester.write('K');
      expect(placeholder, findsNothing);
      await tester.write('');
      expect(placeholder, findsOneWidget);
    });
  });

  group('its name', () {
    testWidgets('is missed in development builds', (tester) async {
      final reports = await reportsOf(() async {
        await tester.pumpWidget(page(make(placeholder: '#0285f7')));
        await tester.pump();
      });
      expect(reports.single, startsWith('pickman: $component'));
      expect(reports.single, contains('no label'));
    });

    testWidgets('comes from a Label, whose press gives it the focus', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final focus = FocusNode();
      addTearDown(focus.dispose);
      final reports = await reportsOf(() async {
        await tester.pumpWidget(
          page(
            Column(
              children: [
                PmLabel(text: 'Email', control: focus),
                make(focusNode: focus),
              ],
            ),
          ),
        );
        await tester.pump();
      });
      expect(reports, isEmpty);
      final [data] = allAnnouncedAs(tester, 'Email');
      expect(data.flagsCollection.isTextField, isTrue);
      await tester.tap(find.text('Email'));
      await tester.pump();
      expect(focus.hasFocus, isTrue);
      expect(tester.testTextInput.isVisible, isTrue);
      semantics.dispose();
    });

    testWidgets('comes from a Field, with all that the Field says', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      Widget inField({String? error, bool disabled = false}) => page(
        FieldScope(
          label: 'Full name',
          description: 'Shown to the agent.',
          error: error,
          required: true,
          disabled: disabled,
          child: make(label: 'Name'),
        ),
      );
      await tester.pumpWidget(inField());
      var data = announcedAs(tester, 'Full name');
      expect(data.hint, 'Shown to the agent.');
      expect(data.validationResult, SemanticsValidationResult.none);
      expect(data.flagsCollection.isRequired, Tristate.isTrue);
      expect(data.flagsCollection.isEnabled, Tristate.isTrue);
      expect(data.hasAction(SemanticsAction.tap), isTrue);
      expect(data.hasAction(SemanticsAction.focus), isTrue);
      expect(allAnnouncedAs(tester, 'Name'), isEmpty);

      await tester.pumpWidget(inField(error: 'Enter a name.', disabled: true));
      await tester.pumpAndSettle();
      data = announcedAs(tester, 'Full name');
      expect(data.hint, 'Enter a name.');
      expect(data.validationResult, SemanticsValidationResult.invalid);
      expect(data.flagsCollection.isEnabled, Tristate.isFalse);
      expect(frameOf(control).line.color, light.destructiveOutline);
      expect(frameOf(control).ring, light.destructiveTintHover);
      await tester.tap(control, warnIfMissed: false);
      await tester.pump();
      expect(tester.testTextInput.isVisible, isFalse);
      semantics.dispose();
    });

    testWidgets('is pressed by a screen reader', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(page(writing(start: 'Alfina')));
      final node = allAnnounced(tester)
          .firstWhere((node) => node.getSemanticsData().label == 'Name');
      tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
        node.id,
        SemanticsAction.focus,
      );
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 6));
      semantics.dispose();
    });
  });

  testWidgets('at rest it asks for no frame, and its caret only blinks', (
    tester,
  ) async {
    await tester.pumpWidget(page(make(label: 'Name')));
    await tester.pumpAndSettle();
    expect(tester.binding.hasScheduledFrame, isFalse);
    await tester.tap(control);
    await tester.pumpAndSettle(ms16);
    final seen = <bool>{};
    for (var blink = 0; blink < 4; blink++) {
      seen.add(tester.editable.cursorCurrentlyVisible);
      expect(tester.hasRunningAnimations, isFalse);
      await tester.pump(const Duration(milliseconds: 500));
    }
    expect(seen, {true, false});
  }, variant: TargetPlatformVariant.all());
});
