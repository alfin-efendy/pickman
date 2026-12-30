// The handles and the toolbar of an Input and of a Textarea: what brings them, what they do, and what takes them
// away again. How they stand to the page around the field is in selection_place_test.dart.

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

void main() {
  // A press that misses would take the tools away, and the test would go on without them.
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
}

void _both(Make make) {
  /// The field with a text that the application holds, in a frame that is wide enough for one line of it.
  Widget field({
    String start = name,
    bool readOnly = false,
    bool disabled = false,
    FocusNode? focusNode,
  }) => SizedBox(
    width: 500,
    child: Writing(
      (value, onValueChange) => make(
        label: 'Name',
        value: value,
        onValueChange: onValueChange,
        readOnly: readOnly,
        disabled: disabled,
        focusNode: focusNode,
      ),
      start: start,
    ),
  );

  Future<Clip> show(
    WidgetTester tester, {
    String start = name,
    bool readOnly = false,
    String? copied = 'copied',
  }) async {
    final clip = tester.clipboard(copied);
    await tester.pumpWidget(page(field(start: start, readOnly: readOnly)));
    return clip;
  }

  void expectTools(WidgetTester tester, int from, int to) {
    final letters = tester.letters(from, to);
    expect(tester.handles, [
      letters.bottomLeft + const Offset(-drop, 0) & const Size.square(drop),
      letters.bottomRight & const Size.square(drop),
    ]);
    expect(tester.toolbar?.bottom, letters.top - gap);
  }

  void expectNone(WidgetTester tester, {String? reason}) {
    expect(tester.handles, isEmpty, reason: reason);
    expect(tester.toolbar, isNull, reason: reason);
  }

  group('a word', () {
    testWidgets('that is tapped twice is selected, with both handles and the '
        'toolbar', (tester) async {
      await show(tester);
      await tester.twiceAt(tester.letterAt(2.5));
      expect(tester.selected, 'Alfina');
      expectTools(tester, 0, 6);
    }, variant: TargetPlatformVariant.all());

    testWidgets('that is pressed long is selected, with both handles and the '
        'toolbar', (tester) async {
      await show(tester);
      await tester.selectWordAt(9.5);
      expect(tester.selected, 'Kusumawardhani');
      expectTools(tester, 7, 21);
    }, variant: TargetPlatformVariant.all());

    testWidgets('that a pen taps twice has them too', (tester) async {
      await show(tester);
      await tester.twiceAt(tester.letterAt(2.5), by: PointerDeviceKind.stylus);
      expectTools(tester, 0, 6);
    });

    testWidgets('has no toolbar until the finger lifts', (tester) async {
      await show(tester);
      final finger = await tester.startGesture(tester.letterAt(2.5));
      await tester.pump(kLongPressTimeout + ms50);
      await tester.pump();
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNull);
      await finger.up();
      await tester.settleAll();
      expectTools(tester, 0, 6);
    });

    testWidgets('has its tools at once, without a movement', (tester) async {
      await show(tester);
      await tester.longPressAt(tester.letterAt(2.5));
      await tester.pump();
      await tester.pump();
      final shown = await shownBy(tester);
      expect(tester.handles, hasLength(2));
      expect(shown.at(tester.handles.last.center), light.primaryOutline);
      expect(
        shown.at(tester.toolbar!.centerLeft + const Offset(4, 0)),
        light.background,
      );
    });
  });

  group('a handle', () {
    for (final (handle, by, from, to) in [
      (1, 3, 0, 9),
      (1, -4, 0, 2),
      (0, 2, 2, 6),
    ]) {
      testWidgets('$handle that is dragged by $by letters takes its end along, '
          'and the other one stays', (tester) async {
        await show(tester);
        await tester.selectWordAt(2.5);
        expect(tester.handles, hasLength(2));
        final finger = await tester.grab(handle);
        // Letter by letter, and not only where it ends.
        for (var step = 1; step <= by.abs(); step++) {
          await finger.moveBy(Offset(letter * by.sign, 0));
          await tester.pump();
          final end = step * by.sign;
          expect(
            tester.selected,
            handle == 1 ? name.substring(0, 6 + end) : name.substring(end, 6),
          );
        }
        expect(tester.handles, hasLength(2));
        expect(tester.toolbar, isNull, reason: 'while it is dragged');
        await finger.up();
        await tester.pump();
        await tester.pump();
        expectTools(tester, from, to);
        expect(tester.writing.told, isEmpty);
      }, variant: TargetPlatformVariant.all());
    }

    testWidgets('is taken anywhere in the 48 by 48 around it', (tester) async {
      await show(tester);
      for (final handle in [0, 1]) {
        for (final corner in const [
          Offset(-23.5, -23.5),
          Offset(23.5, -23.5),
          Offset(-23.5, 23.5),
          Offset(23.5, 23.5),
        ]) {
          await tester.selectWordAt(9.5);
          expect(tester.selected, 'Kusumawardhani');
          expect(tester.handles, hasLength(2));
          final finger = await tester.grab(handle, beside: corner);
          await finger.moveBy(Offset(handle == 0 ? letter : -letter, 0));
          await finger.up();
          await tester.settleAll();
          expect(
            tester.selected,
            handle == 0 ? 'usumawardhani' : 'Kusumawardhan',
            reason: 'handle $handle at $corner',
          );
        }
      }
    });

    testWidgets('goes past the other one, which stays', (tester) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.handles, hasLength(2));
      var finger = await tester.grab(0);
      for (var step = 0; step < 10; step++) {
        await finger.moveBy(const Offset(letter, 0));
        await tester.pump();
        expect(tester.selected, isNotEmpty, reason: 'one letter at least');
        expect(tester.handles, hasLength(2));
      }
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, name.substring(6, 10));
      expectTools(tester, 6, 10);

      finger = await tester.grab(1);
      await finger.moveBy(const Offset(-8 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, name.substring(2, 6));
      expectTools(tester, 2, 6);
    }, variant: TargetPlatformVariant.all());

    testWidgets('of a short word leaves the other one its room', (
      tester,
    ) async {
      await show(tester, start: 'a b c');
      await tester.selectWordAt(2.5);
      expect(tester.selected, 'b');
      expect(tester.handles, hasLength(2));
      // Just on either side of the middle between the two.
      final middle = tester.letters(2, 3).bottomCenter;
      var finger = await tester.startGesture(middle + const Offset(2, 10));
      await finger.moveBy(const Offset(2 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'b c');
      // Its handles would take the finger.
      await tester.tapAt(const Offset(20, 580));
      await tester.settleAll();
      await tester.selectWordAt(2.5);
      finger = await tester.startGesture(middle + const Offset(-2, 10));
      await finger.moveBy(const Offset(-2 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'a b');
    });

    testWidgets('takes no notice of a second finger', (tester) async {
      await show(tester);
      await tester.selectWordAt(9.5);
      expect(tester.handles, hasLength(2));
      final first = await tester.grab(0);
      await first.moveBy(const Offset(letter, 0));
      await tester.pump();
      final second = await tester.grab(1);
      await second.moveBy(const Offset(-3 * letter, 0));
      await tester.pump();
      expect(tester.selected, 'usumawardhani');
      await first.moveBy(const Offset(letter, 0));
      await tester.pump();
      expect(tester.selected, 'sumawardhani');
      await second.up();
      await first.up();
      await tester.settleAll();
      expect(tester.selected, 'sumawardhani');
      expect(tester.toolbar, isNotNull);
    });

    testWidgets('of a text from right to left hangs at the end that it moves', (
      tester,
    ) async {
      tester.clipboard();
      const text = 'שלום עולם';
      await tester.pumpWidget(
        page(
          Directionality(
            textDirection: TextDirection.rtl,
            child: field(start: text),
          ),
        ),
      );
      final field_ = tester.getRect(find.byType(EditableText));
      // An Input leaves room for the caret at the end of its text.
      final right = field_.right;
      Offset at(double index) =>
          Offset(right - index * letter, field_.top + line / 2);
      await tester.longPressAt(at(1.5));
      await tester.settleAll();
      expect(tester.selected, 'שלום');
      expect(tester.handles, hasLength(2));
      final [start, end] = tester.handles;
      expect(start.left - end.right, 4 * letter, reason: 'both hang outside');
      expect(start.left, closeTo(at(0).dx, 3.1));
      var finger = await tester.grab(1);
      await finger.moveBy(const Offset(-3 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, text.substring(0, 7));
      finger = await tester.grab(0);
      await finger.moveBy(const Offset(-8 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, text.substring(7, 8), reason: 'past the other');
      expect(tester.handles[0].left - tester.handles[1].right, letter);
    });

    testWidgets('of a text in both directions hangs where its end is', (
      tester,
    ) async {
      await show(tester, start: 'abc שלום');
      await tester.selectWordAt(1.5);
      expect(tester.selected, 'abc');
      await tester.choose('Select all');
      final [start, end] = tester.handles;
      expect(start.topRight, tester.letters(0, 1).bottomLeft);
      // The text ends at the left of the Hebrew word, so the drop hangs to the left there.
      expect(end.topRight, tester.letters(4, 5).bottomLeft);
      final finger = await tester.grab(1);
      await finger.moveBy(const Offset(2 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'abc של');
      expect(tester.handles[1].topRight, tester.letters(6, 7).bottomLeft);
    });
  });

  group('the toolbar', () {
    testWidgets('has all four words, and each does what it says', (
      tester,
    ) async {
      final clip = await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);

      await tester.choose('Copy');
      expect(clip.text, 'Alfina');
      expect(tester.toolbar, isNull);
      expect(tester.writing.told, isEmpty);

      await tester.selectWordAt(9.5);
      await tester.choose('Cut');
      expect(clip.text, 'Kusumawardhani');
      expect(tester.writing.told, ['Alfina ']);
      expectNone(tester);

      await tester.selectWordAt(2.5);
      await tester.choose('Paste');
      expect(tester.writing.told, ['Alfina ', 'Kusumawardhani ']);
      expect(tester.shown.selection.extentOffset, 14);
      expectNone(tester);

      await tester.selectWordAt(2.5);
      await tester.choose('Select all');
      expect(tester.selected, 'Kusumawardhani ');
      expect(tester.words, ['Cut', 'Copy', 'Paste']);
      expect(tester.handles, hasLength(2));
      expect(
        tester.editable.widget.focusNode.hasPrimaryFocus,
        isTrue,
        reason: 'no button takes the focus',
      );
    }, variant: TargetPlatformVariant.all());

    testWidgets('leaves the selection after a copy as Flutter does it', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      await tester.choose('Copy');
      final isCollapsed =
          defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.fuchsia;
      expect(tester.selected, isCollapsed ? '' : 'Alfina');
      expect(tester.handles, hasLength(isCollapsed ? 0 : 2));
    }, variant: TargetPlatformVariant.all());

    testWidgets('of a read-only text has only "Copy" and "Select all"', (
      tester,
    ) async {
      final clip = await show(tester, readOnly: true);
      final before = clip.asked;
      await tester.selectWordAt(2.5);
      expect(tester.words, ['Copy', 'Select all']);
      expect(tester.handles, hasLength(2));
      expect(clip.asked, before, reason: 'nobody can paste');
      await tester.choose('Select all');
      expect(tester.selected, name);
      expect(tester.words, ['Copy']);
      await tester.choose('Copy');
      expect(clip.text, name);
      expect(tester.writing.told, isEmpty);
    });

    testWidgets('has no "Paste" while the clipboard is empty, and has it once '
        'there is something', (tester) async {
      final clip = await show(tester, copied: null);
      await tester.selectWordAt(2.5);
      expect(tester.words, ['Cut', 'Copy', 'Select all']);
      clip.text = 'from elsewhere';
      await tester.selectWordAt(9.5);
      expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
      clip.text = null;
      await tester.selectWordAt(2.5);
      expect(tester.words, ['Cut', 'Copy', 'Select all']);
    });

    testWidgets('waits for the clipboard, and then has all its buttons', (
      tester,
    ) async {
      final clip = await show(tester);
      await tester.pump();
      clip.answers = Completer();
      await tester.selectWordAt(2.5);
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNull);
      clip.answers!.complete();
      await tester.settleAll();
      expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    });

    testWidgets('does not come when the clipboard answers after the user has '
        'gone on', (tester) async {
      final clip = await show(tester);
      await tester.pump();
      clip.answers = Completer();
      await tester.selectWordAt(2.5);
      expect(tester.handles, hasLength(2));
      await tester.write('typed');
      clip.answers!.complete();
      await tester.settleAll();
      expectNone(tester);
    });

    testWidgets('waits for the answer to its own question', (tester) async {
      final clip = await show(tester);
      await tester.pump();
      final first = clip.answers = Completer();
      await tester.selectWordAt(2.5);
      await tester.tapAt(const Offset(20, 580));
      await tester.settleAll();
      final second = clip.answers = Completer();
      await tester.selectWordAt(9.5);
      first.complete();
      await tester.settleAll();
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNull);
      second.complete();
      await tester.settleAll();
      expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    });

    testWidgets('comes without "Paste" when the clipboard has an error', (
      tester,
    ) async {
      final clip = await show(tester);
      await tester.pump();
      clip.fails = true;
      await tester.selectWordAt(2.5);
      expect(tester.takeException(), isA<PlatformException>());
      expect(tester.words, ['Cut', 'Copy', 'Select all']);
    });

    testWidgets('has the words of the theme, scrolls when they are too long '
        'and cuts none', (tester) async {
      tester.clipboard('copied');
      await tester.pumpWidget(
        app(
          Overlay.wrap(child: Center(child: field())),
          words: german,
        ),
      );
      await tester.selectWordAt(2.5);
      expect(tester.words, [
        'Ausschneiden',
        'Kopieren',
        'Einfügen',
        'Alles auswählen',
      ]);
      expect(tester.toolbar!.width, 320);
      final last = word('Alles auswählen');
      expect(tester.getRect(last).left, greaterThan(tester.toolbar!.right));
      await tester.drag(word('Kopieren'), const Offset(-600, 0));
      await tester.settleAll();
      expect(tester.toolbar!.right - tester.getRect(last).right, 8 + 12);
      expect(tester.selected, 'Alfina');
      await tester.choose('Alles auswählen');
      expect(tester.selected, name);
    });

    testWidgets('is pressed only where the finger lifts inside a button', (
      tester,
    ) async {
      final clip = await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.words, hasLength(4));
      final finger = await tester.startGesture(tester.getCenter(word('Cut')));
      await tester.pump(ms160);
      await finger.moveBy(const Offset(0, -80));
      await tester.pump();
      await finger.up();
      await tester.settleAll();
      expect(clip.text, 'copied');
      expect(tester.words, hasLength(4));
      expect(tester.selected, 'Alfina');
    });

    testWidgets('does one thing for two fingers', (tester) async {
      final clip = await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.words, hasLength(4));
      final one = await tester.startGesture(tester.getCenter(word('Copy')));
      final other = await tester.startGesture(tester.getCenter(word('Cut')));
      await tester.pump(ms160);
      await one.up();
      await other.up();
      await tester.settleAll();
      expect(clip.text, 'Alfina');
      expect(tester.writing.told, isEmpty);
    }, variant: TargetPlatformVariant.all());

    testWidgets('keeps a press on its edge for itself', (tester) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.toolbar, isNotNull);
      await tester.tapAt(tester.toolbar!.topLeft + const Offset(20, 3));
      await tester.settleAll();
      expectTools(tester, 0, 6);
    });
  });

  group('the caret', () {
    testWidgets('shows the toolbar when a finger taps on it, and no handle', (
      tester,
    ) async {
      await show(tester);
      Future<void> tapAt(double index) async {
        await tester.tapAt(tester.letterAt(index));
        await tester.settleAll();
      }

      await tapAt(3.1);
      expectNone(tester, reason: 'the tap that brings the focus');
      await tapAt(3.1);
      expect(tester.words, ['Paste', 'Select all']);
      expect(tester.handles, isEmpty);
      expect(tester.shown.selection.extentOffset, 3);
      expect(tester.toolbar!.bottom, lessThan(tester.letters(3, 3).top - 5));
      await tapAt(3.1);
      expectNone(tester, reason: 'the second tap');
      await tapAt(3.1);
      expect(tester.toolbar, isNotNull);
      await tapAt(5.1);
      expectNone(tester, reason: 'a tap elsewhere in the text');
      expect(tester.shown.selection.extentOffset, 5);
    }, variant: TargetPlatformVariant.all());

    testWidgets('of an empty text shows only what can act', (tester) async {
      final clip = await show(tester, start: '');
      await tester.selectWordAt(0.2);
      expect(tester.words, ['Paste']);
      expect(tester.handles, isEmpty);
      await tester.choose('Paste');
      expect(tester.writing.told, ['copied']);
      expectNone(tester);

      tester.writing.set('');
      clip.text = null;
      await tester.settleAll();
      await tester.selectWordAt(0.2);
      expectNone(tester, reason: 'nothing can act');
    }, variant: TargetPlatformVariant.all());

    testWidgets('a tap on a selection of an iPhone shows the toolbar again', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      await tester.choose('Copy');
      expect(tester.toolbar, isNull);
      await tester.tapAt(tester.letterAt(2.6) - const Offset(0, 7));
      await tester.settleAll();
      expect(tester.selected, 'Alfina');
      expectTools(tester, 0, 6);
      await tester.tapAt(tester.letterAt(2.6) - const Offset(0, 7));
      await tester.settleAll();
      expect(tester.selected, 'Alfina');
      expect(tester.toolbar, isNull);
    }, variant: const TargetPlatformVariant({TargetPlatform.iOS}));
  });

  group('they go', () {
    /// Selects the first word, and sees that there is something to go.
    Future<void> begin(WidgetTester tester) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      expectTools(tester, 0, 6);
    }

    testWidgets('with a tap elsewhere on the page', (tester) async {
      await begin(tester);
      await tester.tapAt(const Offset(20, 580));
      await tester.settleAll();
      expectNone(tester);
    }, variant: TargetPlatformVariant.all());

    testWidgets('when the user types', (tester) async {
      await begin(tester);
      await tester.write('x');
      await tester.settleAll();
      expectNone(tester);
    }, variant: TargetPlatformVariant.all());

    testWidgets('with a mouse, which brings none itself', (tester) async {
      await begin(tester);
      const mouse = PointerDeviceKind.mouse;
      final gesture = await tester.startGesture(
        tester.letterAt(1),
        kind: mouse,
      );
      await tester.pump();
      await tester.pump();
      expectNone(tester, reason: 'the button of the mouse is down');
      await gesture.moveTo(tester.letterAt(3));
      await gesture.moveTo(tester.letterAt(5));
      await gesture.up();
      await tester.settleAll();
      expect(tester.selected, 'lfin');
      expectNone(tester, reason: 'after a drag');
      await tester.twiceAt(tester.letterAt(9.5), by: mouse);
      expect(tester.selected, 'Kusumawardhani');
      expectNone(tester, reason: 'after a double click');
      await tester.tapAt(
        tester.letterAt(9.5),
        kind: mouse,
        buttons: kSecondaryButton,
      );
      await tester.settleAll();
      expectNone(tester, reason: 'after a right click');
    }, variant: TargetPlatformVariant.all());

    testWidgets('with the keys, which bring none', (tester) async {
      await begin(tester);
      await tester.strike(
        LogicalKeyboardKey.arrowRight,
        holding: LogicalKeyboardKey.shiftLeft,
      );
      await tester.settleAll();
      expect(tester.selected, name.substring(0, 7));
      expectNone(tester);
    });

    testWidgets('with the focus', (tester) async {
      await begin(tester);
      FocusManager.instance.primaryFocus!.unfocus();
      await tester.settleAll();
      expectNone(tester);
    });

    testWidgets('with Escape, which leaves the selection', (tester) async {
      await begin(tester);
      expect(await tester.sendKeyEvent(LogicalKeyboardKey.escape), isTrue);
      await tester.settleAll();
      expectNone(tester);
      expect(tester.selected, 'Alfina');
      expect(tester.editable.widget.focusNode.hasFocus, isTrue);
    });

    for (final isGone in [false, true]) {
      for (final isDragged in [false, true]) {
        testWidgets(
          'when the field ${isGone ? 'leaves the page' : 'is disabled'}'
          '${isDragged ? ' under a finger that drags a handle' : ''}',
          (tester) async {
            final focus = FocusNode();
            addTearDown(focus.dispose);
            tester.clipboard('copied');
            await tester.pumpWidget(page(field(focusNode: focus)));
            await tester.selectWordAt(2.5);
            expectTools(tester, 0, 6);
            TestGesture? finger;
            if (isDragged) {
              finger = await tester.grab(1);
              await finger.moveBy(const Offset(letter, 0));
            }
            await tester.pumpWidget(
              page(
                isGone
                    ? const SizedBox.shrink()
                    : field(focusNode: focus, disabled: true),
              ),
            );
            expectNone(tester, reason: 'in the same frame');
            await finger?.moveBy(const Offset(letter, 0));
            await tester.pump();
            await finger?.up();
            await tester.settleAll();
            expectNone(tester);
            expect(tester.takeException(), isNull);
            expect(tester.binding.transientCallbackCount, 0);
            if (isGone) return;
            await tester.pumpWidget(page(field(focusNode: focus)));
            await tester.settleAll();
            expectNone(tester, reason: 'it may be used again');
          },
        );
      }
    }
  });
}
