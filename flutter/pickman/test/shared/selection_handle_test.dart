// What a finger, a pen and a mouse do on a handle, and what goes on to the text below it.

import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

const _family = '👨‍👩‍👧‍👦';

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
  for (final (what, field) in const [
    ('PmInput', PmInput(label: 'Name', value: name)),
    ('PmTextarea', PmTextarea(label: 'Name', value: name, minRows: 1)),
  ]) {
    testWidgets('$what, a tap on a handle outside of the field does nothing', (
      tester,
    ) async {
      tester.clipboard('copied');
      await tester.pumpWidget(page(SizedBox(width: 500, child: field)));
      await tester.selectWordAt(2.5);
      final frame = tester.getRect(find.byWidget(field));
      final drop = tester.handles[1].center;
      expect(frame.bottom + 4, lessThan(drop.dy + 24));
      await tester.tapAt(Offset(drop.dx, frame.bottom + 4));
      await tester.settleAll();
      expect(tester.selected, 'Alfina');
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNotNull);
    });
  }
  group('PmInput, a password', _password);
}

void _both(Make make) {
  Future<Clip> show(WidgetTester tester, {String start = name}) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        SizedBox(
          width: 500,
          child: Writing(
            (value, onValueChange) =>
                make(label: 'Name', value: value, onValueChange: onValueChange),
            start: start,
          ),
        ),
      ),
    );
    return clip;
  }

  void expectNone(WidgetTester tester) {
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
  }

  void expectCaret(WidgetTester tester, int offset) => expect(
    [tester.shown.selection.start, tester.shown.selection.end],
    [offset, offset],
  );

  testWidgets('a handle stops only in front of or behind a letter of several '
      'signs', (tester) async {
    await show(tester, start: 'abc $_family end');
    await tester.selectWordAt(1.5);
    expect(tester.selected, 'abc');
    final finger = await tester.grab(1);
    final ends = <int>{};
    final wide = tester.editable.renderEditable.size.width;
    for (var step = 0; step < wide / (letter / 2); step++) {
      await finger.moveBy(const Offset(letter / 2, 0));
      await tester.pump();
      ends.add(tester.shown.selection.end);
    }
    await finger.up();
    await tester.settleAll();
    const before = 4;
    const behind = before + _family.length;
    expect(ends, containsAll([before, behind]));
    expect(
      ends.where((end) => before < end && end < behind),
      isEmpty,
      reason: 'within the family',
    );
    expect(tester.selected, 'abc $_family end');
  });

  group('in the area of a handle', () {
    testWidgets('a click of the mouse puts the caret into the text', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      expect(tester.handles, hasLength(2));
      await tester.tapAt(tester.letterAt(0.45), kind: PointerDeviceKind.mouse);
      await tester.settleAll();
      expectCaret(tester, 0);
      expectNone(tester);
    }, variant: TargetPlatformVariant.all());

    testWidgets('the mouse selects by dragging', (tester) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      final mouse = await tester.startGesture(
        tester.letterAt(6),
        kind: PointerDeviceKind.mouse,
      );
      for (final index in [8.0, 10.0]) {
        await mouse.moveTo(tester.letterAt(index));
        await tester.pump();
      }
      await mouse.up();
      await tester.settleAll();
      expect(tester.selected, name.substring(6, 10));
      expectNone(tester);
    }, variant: TargetPlatformVariant.all());

    testWidgets(
      'a tap reaches the text without a second down in the application',
      (tester) async {
        await show(tester);
        await tester.selectWordAt(2.5);
        final downs = <int>[];
        void count(PointerEvent event) {
          if (event is PointerDownEvent) downs.add(event.pointer);
        }

        final router = GestureBinding.instance.pointerRouter;
        router.addGlobalRoute(count);
        addTearDown(() => router.removeGlobalRoute(count));
        await tester.tapAt(tester.letterAt(5.8));
        await tester.settleAll();
        expectCaret(tester, 6);
        expect(downs, hasLength(1));
      },
      variant: TargetPlatformVariant.all(),
    );

    testWidgets('a third tap selects all of the line', (tester) async {
      await show(tester, start: 'a b c');
      for (final selected in ['', 'b', 'a b c']) {
        await tester.tapAt(tester.letterAt(2.5));
        await tester.pump(ms50);
        expect(tester.selected, selected);
      }
      await tester.settleAll();
      expect(tester.handles, hasLength(2));
      expect(tester.words, ['Cut', 'Copy', 'Paste']);
    }, variant: TargetPlatformVariant.all());

    testWidgets('a third tap counts from the down, not the later release', (
      tester,
    ) async {
      await show(tester, start: 'a b c');
      final at = tester.letterAt(2.5);
      await tester.tapAt(at);
      await tester.pump(ms50);
      await tester.tapAt(at);
      await tester.pump(kDoubleTapTimeout - ms50);
      expect(tester.selected, 'b');
      final third = await tester.startGesture(at);
      await tester.pump(ms50 * 2);
      await third.up();
      await tester.settleAll();
      expect(tester.selected, 'a b c');
    }, variant: TargetPlatformVariant.all());

    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.stylus]) {
      testWidgets('a tap with ${kind.name} puts the caret there, and a second '
          'one shows the toolbar', (tester) async {
        await show(tester);
        await tester.selectWordAt(2.5);
        for (final hasToolbar in [false, true]) {
          await tester.tapAt(tester.letterAt(5.2), kind: kind);
          await tester.settleAll();
          expectCaret(tester, 5);
          expect(tester.handles, isEmpty);
          expect(tester.toolbar, hasToolbar ? isNotNull : isNull);
        }
      }, variant: TargetPlatformVariant.all());
    }

    testWidgets('a tap on the drop itself is one on the text above it', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(9.5);
      expect(tester.selected, 'Kusumawardhani');
      await tester.tapAt(tester.handles[0].center);
      await tester.settleAll();
      expectCaret(tester, 6);
      expectNone(tester);
    });

    testWidgets('a finger that rests first still takes the handle along', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      final finger = await tester.startGesture(tester.letterAt(5.8));
      await tester.pump(const Duration(seconds: 1));
      expect(tester.selected, 'Alfina');
      await finger.moveBy(const Offset(-2 * letter, 0));
      await tester.pump();
      expect(tester.selected, 'Alfi');
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'Alfi');
      expect(tester.toolbar, isNotNull);
    }, variant: TargetPlatformVariant.all());

    testWidgets('a finger that only rests there leaves everything', (
      tester,
    ) async {
      await show(tester);
      await tester.selectWordAt(2.5);
      final finger = await tester.startGesture(tester.letterAt(5.8));
      await tester.pump(const Duration(seconds: 1));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'Alfina');
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNotNull);
    }, variant: TargetPlatformVariant.all());
  });

  testWidgets('a finger on a handle takes no other selection along', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(2.5);
    final finger = await tester.grab(1);
    await tester.selectWordAt(14.5);
    expect(tester.selected, 'Kusumawardhani');
    await finger.moveBy(const Offset(-2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'Kusumawardhani');
    expect(tester.toolbar, isNotNull);
  });

  testWidgets('a finger resting on a handle does not drag a later Select all', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(2.5);
    final finger = await tester.grab(1);
    await tester.tapAt(
      tester.getRect(word('Select all')).intersect(tester.toolbar!).center,
    );
    await tester.pump();
    expect(tester.selected, name);
    await finger.moveBy(const Offset(-2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, name);
  });

  testWidgets('a tap on a handle does not reach a replacement text', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(2.5);
    final finger = await tester.startGesture(tester.letterAt(5.8));
    tester.writing.set('Orange and plums');
    await tester.pump();
    expect(tester.selected, 'Orange');
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'Orange');
  });

  testWidgets('a tap in the middle of a selection puts the caret there', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(9.5);
    for (final hasToolbar in [false, true]) {
      await tester.tapAt(tester.letterAt(14.1));
      await tester.settleAll();
      expectCaret(tester, 14);
      expect(tester.handles, isEmpty);
      expect(tester.toolbar, hasToolbar ? isNotNull : isNull);
    }
    await tester.write('x');
    expect(tester.writing.told, hasLength(1));
  }, variant: TargetPlatformVariant.all());

  testWidgets('a handle that is dragged after a copy brings the toolbar back, '
      'with what can act then', (tester) async {
    final clip = await show(tester);
    await tester.selectWordAt(2.5);
    await tester.choose('Copy');
    expect(tester.handles, hasLength(2));
    expect(tester.toolbar, isNull);
    clip
      ..text = null
      ..answers = Completer();
    final finger = await tester.grab(0);
    await finger.moveBy(const Offset(2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'fina');
    expect(tester.toolbar, isNull, reason: 'before the clipboard answers');
    clip.answers!.complete();
    await tester.settleAll();
    expect(tester.words, ['Cut', 'Copy', 'Select all']);
  }, variant: _keepsAfterCopy);
}

/// Where Flutter leaves the selection after a copy.
const _keepsAfterCopy = TargetPlatformVariant({
  TargetPlatform.iOS,
  TargetPlatform.macOS,
  TargetPlatform.linux,
  TargetPlatform.windows,
});

/// Flutter draws one dot for each code unit, so two of them for an emoji.
void _password() {
  const secret = 'abc😀';

  Future<Clip> show(WidgetTester tester) async {
    final clip = tester.clipboard('X');
    await tester.pumpWidget(
      page(
        SizedBox(
          width: 500,
          child: Writing(
            (value, onValueChange) => PmInput(
              label: 'Password',
              kind: PmInputKind.password,
              value: value,
              onValueChange: onValueChange,
            ),
            start: secret,
          ),
        ),
      ),
    );
    return clip;
  }

  testWidgets('no handle stops within an emoji', (tester) async {
    await show(tester);
    await tester.selectWordAt(1.5);
    expect(tester.selected, secret);
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(-letter, 0));
    await tester.pump();
    expect(tester.selected, 'abc');
    await finger.up();
    await tester.settleAll();
    await tester.choose('Paste');
    expect(tester.writing.told, ['X😀']);
  });

  for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
    testWidgets('no tap with ${kind.name} puts the caret within an emoji', (
      tester,
    ) async {
      await show(tester);
      await tester.tapAt(tester.letterAt(4.1), kind: kind);
      await tester.settleAll();
      expect(tester.shown.selection.extentOffset, 3);
    }, variant: TargetPlatformVariant.all());
  }

  testWidgets('no mouse that drags stops within an emoji', (tester) async {
    await show(tester);
    final mouse = await tester.startGesture(
      tester.letterAt(0.1),
      kind: PointerDeviceKind.mouse,
    );
    await mouse.moveTo(tester.letterAt(2));
    await mouse.moveTo(tester.letterAt(4.1));
    await tester.pump();
    expect(tester.selected, 'abc');
    await mouse.moveTo(tester.letterAt(5.1));
    await tester.pump();
    expect(tester.selected, secret);
    await mouse.up();
  }, variant: TargetPlatformVariant.all());
}
