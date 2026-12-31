// One press of Enter submits once, however long it is held.
//
// Every engine first sends the key to the framework, and asks for the action of the text field only once that has
// answered that it does not take the key. So an action comes behind its key event, and none for a repeat that the
// framework took.

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/text_stage.dart';

const enter = LogicalKeyboardKey.enter;

/// The systems that send a key again while it is held.
const repeating = TargetPlatformVariant({
  TargetPlatform.android,
  TargetPlatform.windows,
  TargetPlatform.macOS,
  TargetPlatform.linux,
});

extension on TargetPlatformVariant {
  TargetPlatformVariant without(TargetPlatform system) =>
      TargetPlatformVariant(values.difference({system}));
}

/// Two Inputs and a Button. What stands in the first Input, and what it is, a test may change.
class Two extends StatefulWidget {
  const Two({super.key, required this.told, this.onFirst});

  final List<String> told;

  /// What the application does when the first one submits.
  final void Function(TwoState application)? onFirst;

  @override
  State<Two> createState() => TwoState();
}

class TwoState extends State<Two> {
  final first = FocusNode();
  final second = FocusNode();
  final other = FocusNode();
  var text = 'one';
  var isDisabled = false;
  var isReadOnly = false;

  void change(VoidCallback change) => setState(change);

  @override
  void dispose() {
    for (final node in [first, second, other]) {
      node.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      PmInput(
        label: 'First',
        value: text,
        onValueChange: (next) => setState(() => text = next),
        focusNode: first,
        disabled: isDisabled,
        readOnly: isReadOnly,
        onSubmit: () {
          widget.told.add('first "$text"');
          widget.onFirst?.call(this);
        },
      ),
      PmInput(
        label: 'Second',
        focusNode: second,
        onSubmit: () => widget.told.add('second'),
      ),
      PmButton(
        label: 'Send',
        focusNode: other,
        onPress: () {
          widget.told.add('send');
          second.requestFocus();
        },
      ),
    ],
  );
}

void main() {
  final told = <String>[];
  setUp(told.clear);

  EditableTextState firstField(WidgetTester tester) =>
      tester.state(find.byType(EditableText).first);

  /// The engine asks the field that has the connection for the action of its Enter.
  Future<void> act(WidgetTester tester) async {
    if (!tester.testTextInput.hasAnyClients) return;
    await tester.testTextInput.receiveAction(TextInputAction.done);
  }

  Future<void> down(
    WidgetTester tester, [
    LogicalKeyboardKey key = enter,
  ]) async {
    final isTaken = await tester.sendKeyDownEvent(key);
    if (!isTaken) await act(tester);
    await tester.pump();
  }

  /// The window goes away and comes back.
  Future<void> leave(WidgetTester tester) async {
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pump();
    await tester.pump();
  }

  Future<void> repeat(
    WidgetTester tester, {
    LogicalKeyboardKey key = enter,
  }) async {
    for (var time = 0; time < 5; time++) {
      final isTaken = await tester.sendKeyRepeatEvent(key);
      if (!isTaken) await act(tester);
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  Future<void> up(WidgetTester tester, [LogicalKeyboardKey key = enter]) async {
    await tester.sendKeyUpEvent(key);
    await tester.pump();
  }

  /// A text with a word in composition, as an input method gives it.
  Future<void> compose(WidgetTester tester, String text) async {
    tester.testTextInput.updateEditingValue(
      TextEditingValue(
        text: text,
        selection: TextSelection.collapsed(offset: text.length),
        composing: TextRange(start: 0, end: text.length),
      ),
    );
    await tester.pump();
  }

  Future<TwoState> begin(
    WidgetTester tester, {
    void Function(TwoState application)? onFirst,
  }) async {
    // On a computer Flutter takes the focus away while the window is, and gives it back.
    FocusManager.instance.listenToApplicationLifecycleChangesIfSupported();
    await tester.pumpWidget(page(Two(told: told, onFirst: onFirst)));
    final application = tester.state<TwoState>(find.byType(Two));
    application.first.requestFocus();
    await tester.pump();
    await tester.pump();
    return application;
  }

  for (final (name, key, systems) in [
    ('Enter', enter, repeating),
    (
      'the Enter of the numbers',
      LogicalKeyboardKey.numpadEnter,
      // The tests of Flutter have no such key for Windows.
      const TargetPlatformVariant({
        TargetPlatform.android,
        TargetPlatform.macOS,
        TargetPlatform.linux,
      }),
    ),
  ]) {
    testWidgets('submits once while $name is held, and again with the next '
        'press', (tester) async {
      await begin(tester);
      for (var press = 1; press <= 3; press++) {
        await down(tester, key);
        expect(told, hasLength(press));
        await repeat(tester, key: key);
        expect(told, hasLength(press));
        await up(tester, key);
        expect(told, hasLength(press));
      }
    }, variant: systems);
  }

  testWidgets('the Enter of a keyboard on the screen counts each time, also '
      'right behind a held one', (tester) async {
    await begin(tester);
    await act(tester);
    await act(tester);
    expect(told, hasLength(2));
    await down(tester);
    await repeat(tester);
    await up(tester);
    expect(told, hasLength(3));
    await act(tester);
    await act(tester);
    expect(told, hasLength(5));
  }, variant: TargetPlatformVariant.all());

  testWidgets('the Enter of a keyboard on the screen counts too while a key is '
      'held down, in the same Input and in the next one', (tester) async {
    await begin(tester);
    await down(tester);
    await act(tester);
    expect(told, ['first "one"', 'first "one"']);
    await repeat(tester);
    await act(tester);
    expect(told, hasLength(3));
    await tester.tap(find.byType(PmInput).last);
    await tester.pump();
    await tester.pump();
    told.clear();
    await repeat(tester);
    expect(told, isEmpty);
    await act(tester);
    expect(told, ['second']);
    await up(tester);
    await act(tester);
    expect(told, ['second', 'second']);
  }, variant: repeating);

  testWidgets('one that ends a composition does no more while it is held', (
    tester,
  ) async {
    await begin(tester);
    await compose(tester, 'kana');
    await down(tester);
    // On a phone it submits as well, as the user of the kit decided.
    final isPhone = defaultTargetPlatform == TargetPlatform.android;
    final once = isPhone ? ['first "kana"'] : <String>[];
    expect(told, once);
    await repeat(tester);
    expect(told, once);
    expect(firstField(tester).textEditingValue.composing, TextRange.empty);
    await up(tester);
    told.clear();
    await down(tester);
    expect(told, ['first "kana"']);
    await up(tester);
  }, variant: repeating);

  testWidgets('a word in composition keeps its repeats on a computer, where '
      'they submit nothing', (tester) async {
    await begin(tester);
    await compose(tester, 'kana');
    final isPhone = defaultTargetPlatform == TargetPlatform.android;
    // The input method has kept the first press, and goes on with the word.
    await tester.sendKeyDownEvent(enter);
    for (var time = 0; time < 3; time++) {
      // A phone asks the input method before Flutter, and would submit.
      expect(await tester.sendKeyRepeatEvent(enter), isPhone);
      await tester.pump();
    }
    expect(firstField(tester).textEditingValue.composing.isValid, isTrue);
    // Then it gives its text, and the key is still down.
    tester.testTextInput.enterText('word');
    await repeat(tester);
    await up(tester);
    expect(told, isEmpty);
  }, variant: repeating);

  final changes = <String, void Function(TwoState application)>{
    'clears the text': (application) =>
        application.change(() => application.text = ''),
    'disables the field': (application) =>
        application.change(() => application.isDisabled = true),
    'makes it read-only': (application) =>
        application.change(() => application.isReadOnly = true),
    'gives the focus to the next Input': (application) =>
        application.second.requestFocus(),
    'disables it and gives the focus to the next Input': (application) {
      application.change(() => application.isDisabled = true);
      application.second.requestFocus();
    },
  };
  for (final MapEntry(key: name, value: change) in changes.entries) {
    testWidgets('nothing submits again when the application $name', (
      tester,
    ) async {
      final application = await begin(tester, onFirst: change);
      await down(tester);
      expect(told, ['first "one"']);
      await repeat(tester);
      expect(told, hasLength(1));
      // It takes that back while the key is still down.
      application.change(() {
        application
          ..isDisabled = false
          ..isReadOnly = false;
      });
      await tester.pump();
      application.first.requestFocus();
      await tester.pump();
      await tester.pump();
      await repeat(tester);
      expect(told, hasLength(1));
      await up(tester);
      application.second.requestFocus();
      await tester.pump();
      await tester.pump();
      await down(tester);
      expect(told, ['first "one"', 'second']);
      await up(tester);
    }, variant: repeating);
  }

  testWidgets('a Button that gives an Input the focus keeps its Enter', (
    tester,
  ) async {
    final application = await begin(tester);
    application.other.requestFocus();
    await tester.pump();
    await tester.pump();
    await down(tester);
    await tester.pump();
    expect(told, ['send']);
    expect(application.second.hasFocus, isTrue);
    await repeat(tester);
    expect(told, ['send']);
    await up(tester);
    await down(tester);
    expect(told, ['send', 'second']);
    await up(tester);
  }, variant: repeating);

  // The engine sends the keys on while a frame takes long, and hears the answers late.
  for (final (name, keys, presses) in [
    ('all of them', ['down', 'repeat', 'repeat', 'answers', 'up'], 1),
    ('the last one', ['down', 'answers', 'repeat', 'up', 'answers'], 1),
    (
      'one behind the next press',
      ['down', 'answers', 'repeat', 'up', 'down', 'answer', 'up', 'answers'],
      2,
    ),
    (
      'one long after the release',
      ['down', 'answers', 'repeat', 'up', 'wait', 'answers'],
      1,
    ),
    ('two presses', ['down', 'up', 'down', 'up', 'answers'], 2),
  ]) {
    testWidgets('answers that come late neither lose a press nor add one: '
        '$name', (tester) async {
      await begin(tester);
      var open = 0;
      for (final key in keys) {
        switch (key) {
          case 'down':
            if (!await tester.sendKeyDownEvent(enter)) open++;
          case 'repeat':
            if (!await tester.sendKeyRepeatEvent(enter)) open++;
          case 'up':
            await tester.sendKeyUpEvent(enter);
          case 'answer' || 'answers':
            while (open > 0) {
              await act(tester);
              open--;
              if (key == 'answer') break;
            }
          case 'wait':
            for (var frame = 0; frame < 5; frame++) {
              await tester.pump(const Duration(milliseconds: 16));
            }
        }
      }
      expect(told, hasLength(presses));
    }, variant: repeating);
  }

  group('a key that was held when the window went away', () {
    testWidgets('and is still down submits nothing', (tester) async {
      await begin(tester);
      await down(tester);
      await repeat(tester);
      await leave(tester);
      await repeat(tester);
      expect(told, hasLength(1));
      await up(tester);
      await down(tester);
      expect(told, hasLength(2));
      await up(tester);
    }, variant: repeating.without(TargetPlatform.linux));

    testWidgets('and was let go there submits with its next press', (
      tester,
    ) async {
      final application = await begin(tester);
      for (final (field, name) in [
        (application.first, 'first "one"'),
        (application.second, 'second'),
      ]) {
        told.clear();
        application.first.requestFocus();
        await tester.pump();
        await tester.pump();
        await down(tester);
        expect(told, ['first "one"']);
        await leave(tester);
        field.requestFocus();
        await tester.pump();
        await tester.pump();
        told.clear();
        // Linux has not heard that the key was let go, and calls the press a repeat.
        final isTaken = await tester.sendKeyRepeatEvent(enter);
        expect(isTaken, isFalse);
        await act(tester);
        expect(told, [name]);
        await repeat(tester);
        expect(told, [name]);
        await up(tester);
        await down(tester);
        await repeat(tester);
        expect(told, [name, name]);
        await up(tester);
      }
      // That was one for all of them: the next one that gets the focus with the held key submits nothing.
      told.clear();
      application.first.requestFocus();
      await tester.pump();
      await down(tester);
      application.second.requestFocus();
      await tester.pump();
      await repeat(tester);
      expect(told, ['first "one"']);
      await up(tester);
    }, variant: TargetPlatformVariant.only(TargetPlatform.linux));

    for (final (held, other) in [
      (enter, LogicalKeyboardKey.numpadEnter),
      (LogicalKeyboardKey.numpadEnter, enter),
    ]) {
      testWidgets('and was let go there counts even after a press of the other '
          'Enter: ${held.keyLabel}', (tester) async {
        await begin(tester);
        await down(tester, held);
        await leave(tester);
        await down(tester, other);
        await repeat(tester, key: other);
        await up(tester, other);
        expect(told, hasLength(2));
        // Linux still calls the new press of the first key a repeat.
        if (!await tester.sendKeyRepeatEvent(held)) await act(tester);
        await repeat(tester, key: held);
        await up(tester, held);
        expect(told, hasLength(3));
      }, variant: TargetPlatformVariant.only(TargetPlatform.linux));
    }

    testWidgets('and was not Enter changes nothing', (tester) async {
      await begin(tester);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await leave(tester);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await down(tester);
      await repeat(tester);
      expect(told, hasLength(1));
      await up(tester);
    }, variant: repeating);
  });

  group('the shortcuts of an application around the field', () {
    for (final (name, held, times) in [
      ('get each repeat', const SingleActivator(enter), 6),
      (
        'may leave the repeats out, and nothing submits then',
        const SingleActivator(enter, includeRepeats: false),
        1,
      ),
    ]) {
      testWidgets(name, (tester) async {
        var called = 0;
        await tester.pumpWidget(
          page(
            CallbackShortcuts(
              bindings: {held: () => called++},
              child: Two(told: told),
            ),
          ),
        );
        tester.state<TwoState>(find.byType(Two)).first.requestFocus();
        await tester.pump();
        await tester.pump();
        await down(tester);
        await repeat(tester);
        await up(tester);
        expect(called, times);
        expect(told, isEmpty);
      }, variant: repeating);
    }

    testWidgets('get Enter with another key, and its repeats submit nothing', (
      tester,
    ) async {
      var called = 0;
      await tester.pumpWidget(
        page(
          CallbackShortcuts(
            bindings: {
              const SingleActivator(enter, control: true): () => called++,
            },
            child: Two(told: told),
          ),
        ),
      );
      tester.state<TwoState>(find.byType(Two)).first.requestFocus();
      await tester.pump();
      await tester.pump();
      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await down(tester);
      await repeat(tester);
      expect(called, 6);
      expect(told, isEmpty);
      // The key that is still held is no press of Enter alone.
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await repeat(tester);
      expect(told, isEmpty);
      await up(tester);
      await down(tester);
      expect(told, hasLength(1));
      await up(tester);
    }, variant: repeating);
  });

  testWidgets(
    'an Input takes no key when it has not the focus, nor once it has '
    'gone',
    (tester) async {
      final application = await begin(tester);
      await down(tester);
      expect(await tester.sendKeyRepeatEvent(enter), isTrue);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      expect(await tester.sendKeyRepeatEvent(LogicalKeyboardKey.keyA), isFalse);
      application.first.unfocus();
      await tester.pump();
      expect(await tester.sendKeyRepeatEvent(enter), isFalse);
      application.first.requestFocus();
      await tester.pump();
      expect(await tester.sendKeyRepeatEvent(enter), isTrue);
      await tester.pumpWidget(page(const SizedBox()));
      expect(await tester.sendKeyRepeatEvent(enter), isFalse);
    },
    variant: repeating,
  );

  testWidgets('a held one goes on adding lines in a Textarea', (tester) async {
    await tester.pumpWidget(
      page(
        Writing(
          (text, setText) =>
              PmTextarea(label: 'Notes', value: text, onValueChange: setText),
        ),
      ),
    );
    await tester.tap(find.byType(PmTextarea));
    await tester.pump();
    // The engine adds the line itself, and asks for an action that changes nothing.
    for (var line = 1; line <= 4; line++) {
      final isTaken = line == 1
          ? await tester.sendKeyDownEvent(enter)
          : await tester.sendKeyRepeatEvent(enter);
      expect(isTaken, isFalse);
      await tester.write('\n' * line);
      await tester.testTextInput.receiveAction(TextInputAction.newline);
      await tester.pump();
      expect(tester.shown.text, '\n' * line);
    }
    await tester.sendKeyUpEvent(enter);
    expect(tester.writing.told, hasLength(4));
  }, variant: repeating);
}
