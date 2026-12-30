// What a press on the toolbar, a wish of a screen reader or of a key, and an answer of the clipboard belong to: the
// text and the selection that stood there when they began.

import 'dart:async';

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
}

const _other = 'Orange and plums';

void _both(Make make) {
  Widget field({
    bool readOnly = false,
    bool disabled = false,
    Key? key,
    FocusNode? focusNode,
  }) => SizedBox(
    key: key,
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
      start: name,
    ),
  );

  /// The field with its first word selected by a finger.
  Future<Clip> begin(WidgetTester tester, {String? copied = 'copied'}) async {
    final clip = tester.clipboard(copied);
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expect(tester.handles, hasLength(2));
    return clip;
  }

  Future<void> controlAnd(WidgetTester tester, LogicalKeyboardKey key) =>
      tester.strike(key, holding: LogicalKeyboardKey.controlLeft);

  /// What ends the right to change this text, and gives it back.
  final ends = <String, Future<void> Function(WidgetTester tester)>{
    'the focus went and came back': (tester) async {
      FocusManager.instance.primaryFocus!.unfocus();
      await tester.settleAll();
      await tester.selectWordAt(9.5);
    },
    'the focus went and came back within a frame': (tester) async {
      final node = tester.editable.widget.focusNode..unfocus();
      await tester.idle();
      expect(node.hasFocus, isFalse);
      node.requestFocus();
      await tester.idle();
      expect(node.hasFocus, isTrue);
      await tester.settleAll();
    },
    'the field was disabled for a moment': (tester) async {
      await tester.pumpWidget(page(field(disabled: true)));
      await tester.settleAll();
      await tester.pumpWidget(page(field()));
      await tester.selectWordAt(9.5);
    },
    'the text was read only for a moment': (tester) async {
      await tester.pumpWidget(page(field(readOnly: true)));
      await tester.pumpWidget(page(field()));
      await tester.settleAll();
    },
    'the application has set another text': (tester) async {
      tester.writing.set(_other);
      await tester.settleAll();
    },
  };

  group('a late text of the clipboard does nothing when', () {
    final all = {
      ...ends,
      'another word is selected': (WidgetTester tester) =>
          tester.selectWordAt(9.5),
      'the user has typed': (WidgetTester tester) => tester.write('typed'),
    };
    for (final MapEntry(key: what, value: happens) in all.entries) {
      testWidgets(what, (tester) async {
        final clip = await begin(tester);
        clip.gives = Completer();
        await tester.choose('Paste');
        await happens(tester);
        final before = tester.shown.text;
        final told = [...tester.writing.told];
        clip.gives!.complete();
        await tester.settleAll();
        expect(tester.shown.text, before);
        expect(tester.writing.told, told);
      });
    }

    for (final MapEntry(key: what, value: happens) in ends.entries) {
      testWidgets('$what, for a key too', (tester) async {
        final clip = await begin(tester);
        clip.gives = Completer();
        await controlAnd(tester, LogicalKeyboardKey.keyV);
        await happens(tester);
        clip.gives!.complete();
        await tester.settleAll();
        expect(tester.writing.told, isEmpty);
      });
    }
  });

  for (final byKey in [false, true]) {
    testWidgets('a late paste by ${byKey ? 'key' : 'touch'} stops as soon as '
        'a new node cannot take the focus', (tester) async {
      final clip = tester.clipboard('copied');
      final next = FocusNode();
      addTearDown(next.dispose);
      Widget show(FocusNode? node) => page(
        ExcludeFocus(
          excluding: node != null,
          child: field(focusNode: node),
        ),
      );
      await tester.pumpWidget(show(null));
      await tester.selectWordAt(2.5);
      clip.gives = Completer();
      if (byKey) {
        await controlAnd(tester, LogicalKeyboardKey.keyV);
      } else {
        await tester.choose('Paste');
      }
      await tester.pumpWidget(show(next));
      expect(next.hasFocus, isFalse);
      // After the attempted handover, before the next build.
      clip.gives!.complete();
      await tester.idle();
      await tester.settleAll();
      expect(tester.writing.told, isEmpty);
    });
  }

  testWidgets('a key pastes twice when it is struck twice before the clipboard '
      'answers', (tester) async {
    final clip = await begin(tester, copied: 'ab');
    clip.gives = Completer();
    await controlAnd(tester, LogicalKeyboardKey.keyV);
    await controlAnd(tester, LogicalKeyboardKey.keyV);
    clip.gives!.complete();
    await tester.settleAll();
    expect(tester.shown.text, 'abab Kusumawardhani');
  });

  group('an empty text in the clipboard changes nothing', () {
    testWidgets('from the toolbar', (tester) async {
      final clip = await begin(tester);
      clip.text = '';
      await tester.choose('Paste');
      expect(tester.writing.told, isEmpty);
      expect(tester.selected, 'Alfina');
    });

    testWidgets('from a key', (tester) async {
      final clip = await begin(tester);
      clip.text = '';
      await controlAnd(tester, LogicalKeyboardKey.keyV);
      await tester.settleAll();
      expect(tester.writing.told, isEmpty);
    });
  });

  group('a press on "Cut" does nothing when', () {
    void expectNoCut(WidgetTester tester, Clip clip, String text) {
      expect(clip.text, 'copied');
      expect(tester.writing.told, isEmpty);
      expect(tester.shown.text, text);
    }

    for (final isLater in [false, true]) {
      final when = isLater ? 'some frames before' : 'just before';

      testWidgets('another finger selects all $when', (tester) async {
        final clip = await begin(tester);
        final all = tester
            .getRect(word('Select all'))
            .intersect(tester.toolbar!);
        final one = await tester.startGesture(all.center);
        final other = await tester.startGesture(tester.getCenter(word('Cut')));
        await tester.pump(ms160);
        await one.up();
        expect(tester.selected, name);
        if (isLater) await tester.settleAll();
        await other.up();
        await tester.settleAll();
        expectNoCut(tester, clip, name);
        // The next press is one of its own.
        await tester.choose('Cut');
        expect(clip.text, name);
      });

      testWidgets('the application sets another text $when', (tester) async {
        final clip = await begin(tester);
        final finger = await tester.startGesture(tester.getCenter(word('Cut')));
        await tester.pump(ms160);
        tester.writing.set(_other);
        await tester.pump();
        if (isLater) await tester.settleAll();
        await finger.up();
        await tester.settleAll();
        expectNoCut(tester, clip, _other);
      });
    }

    testWidgets('the text was read only for a moment', (tester) async {
      final clip = await begin(tester);
      final finger = await tester.startGesture(tester.getCenter(word('Cut')));
      await tester.pump(ms160);
      await tester.pumpWidget(page(field(readOnly: true)));
      await tester.pumpWidget(page(field()));
      await tester.settleAll();
      await finger.up();
      await tester.settleAll();
      expectNoCut(tester, clip, name);
    });
  });

  group('the buttons are those of the last answer when', () {
    for (final isLate in [true, false]) {
      testWidgets('an older one comes later and says $isLate', (tester) async {
        await tester.pumpWidget(page(field()));
        final late_ = Completer<void>();
        tester.answersWith(isLate, after: late_.future);
        await tester.selectWordAt(2.5);
        expect(tester.handles, hasLength(2));
        expect(tester.toolbar, isNull);
        await tester.tapAt(const Offset(20, 580));
        await tester.settleAll();
        tester.answersWith(!isLate);
        await tester.selectWordAt(9.5);
        final words = ['Cut', 'Copy', if (!isLate) 'Paste', 'Select all'];
        expect(tester.words, words);
        late_.complete();
        await tester.settleAll();
        expect(tester.words, words);
      });
    }

    testWidgets('the text becomes read only before it comes', (tester) async {
      final clip = tester.clipboard('copied');
      await tester.pumpWidget(page(field()));
      await tester.settleAll();
      clip.answers = Completer();
      await tester.selectWordAt(2.5);
      expect(tester.toolbar, isNull);
      await tester.pumpWidget(page(field(readOnly: true)));
      await tester.pump();
      expect(tester.words, ['Copy', 'Select all']);
      clip.answers!.complete();
      await tester.settleAll();
      expect(tester.words, ['Copy', 'Select all']);
    });
  });

  testWidgets('a field that takes the place of another one with its focus asks '
      'too', (tester) async {
    tester.clipboard('copied');
    final focus = FocusNode();
    addTearDown(focus.dispose);
    for (final key in const [ValueKey(1), ValueKey(2)]) {
      await tester.pumpWidget(page(field(key: key, focusNode: focus)));
      await tester.selectWordAt(2.5);
      expect(focus.hasFocus, isTrue);
      expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    }
  });

  group('a screen reader', () {
    const paste = SemanticsAction.paste;
    bool canPaste(WidgetTester tester) =>
        announcedAs(tester, 'Name').hasAction(paste);
    void does(WidgetTester tester, SemanticsAction action) =>
        tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
          tester.getSemantics(find.byType(EditableText)).id,
          action,
        );

    testWidgets('can paste what another application has copied, without a '
        'toolbar', (tester) async {
      final clip = tester.clipboard();
      await tester.pumpWidget(page(field()));
      await tester.tapAt(tester.letterAt(6.1));
      await tester.settleAll();
      expect(canPaste(tester), isFalse);
      final binding = tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      clip.text = 'there';
      binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.settleAll();
      expect(canPaste(tester), isTrue);
      expect(tester.toolbar, isNull);
      does(tester, paste);
      await tester.settleAll();
      expect(tester.writing.told, ['Alfinathere Kusumawardhani']);
    });

    testWidgets('a copy ends an earlier paste even where the selection stays', (
      tester,
    ) async {
      final clip = await begin(tester);
      clip.gives = Completer();
      await tester.choose('Paste');
      does(tester, SemanticsAction.copy);
      await tester.settleAll();
      expect(clip.text, 'Alfina');
      expect(tester.selected, 'Alfina');
      clip.gives!.complete();
      await tester.settleAll();
      expect(tester.selected, 'Alfina', reason: 'no late paste over the word');
      expect(tester.writing.told, isEmpty);
    }, variant: const TargetPlatformVariant({TargetPlatform.iOS}));

    testWidgets('can do the next thing after one that changed nothing', (
      tester,
    ) async {
      final clip = await begin(tester);
      await tester.strike(LogicalKeyboardKey.escape);
      await tester.settleAll();
      clip.text = '';
      does(tester, paste);
      await tester.settleAll();
      expect(tester.writing.told, isEmpty);
      clip.text = 'one';
      does(tester, paste);
      await tester.settleAll();
      expect(tester.writing.told, ['one Kusumawardhani']);
    });

    testWidgets('can paste what a key has copied', (tester) async {
      await begin(tester, copied: null);
      expect(canPaste(tester), isFalse);
      await controlAnd(tester, LogicalKeyboardKey.keyC);
      await tester.settleAll();
      expect(canPaste(tester), isTrue);
    });

    testWidgets('cuts by the action of the field', (tester) async {
      final clip = await begin(tester);
      does(tester, SemanticsAction.cut);
      await tester.settleAll();
      expect(clip.text, 'Alfina');
      expect(tester.writing.told, [' Kusumawardhani']);
      expect(tester.handles, isEmpty);
    });
  });
}

extension on WidgetTester {
  /// What the system says from now on when it is asked whether there is a text to paste, once [after] is over.
  void answersWith(bool isThere, {Future<void>? after}) {
    final messenger = binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method != 'Clipboard.hasStrings') return null;
      await after;
      return {'value': isThere};
    });
    addTearDown(
      () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
  }
}
