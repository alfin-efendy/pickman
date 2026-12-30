// One press of Enter submits once, however long it is held.
//
// Every engine first sends the key to the framework, and asks for the action of the text field only once that has
// answered that it does not take the key. So an action comes behind its key event, and behind each repeat.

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

  testWidgets('one that the input method has kept submits nothing when it is '
      'held on', (tester) async {
    await begin(tester);
    await compose(tester, 'kana');
    // It gives its text, and asks for no action.
    await tester.sendKeyDownEvent(enter);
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

  testWidgets('repeats that the application was too slow for submit nothing '
      'behind the release', (tester) async {
    await begin(tester);
    await down(tester);
    // The engine sends the keys on while a frame takes long, and hears the answers late.
    for (var time = 0; time < 3; time++) {
      await tester.sendKeyRepeatEvent(enter);
    }
    await tester.sendKeyUpEvent(enter);
    for (var time = 0; time < 3; time++) {
      await act(tester);
    }
    expect(told, hasLength(1));
    await act(tester);
    expect(told, hasLength(2), reason: 'this one is of no key');
    await tester.pump();
  }, variant: repeating);

  testWidgets('repeats that no field was asked about are forgotten soon', (
    tester,
  ) async {
    final application = await begin(tester);
    application.other.requestFocus();
    await tester.pump();
    await tester.sendKeyRepeatEvent(enter);
    await tester.sendKeyUpEvent(enter);
    application.first.requestFocus();
    for (var frame = 0; frame < 3; frame++) {
      await tester.pump();
    }
    await act(tester);
    expect(told, ['first "one"']);
  }, variant: repeating);

  testWidgets('a key that was let go while the window was away does not keep '
      'the next Enter', (tester) async {
    await begin(tester);
    await down(tester);
    await repeat(tester);
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pump();
    await act(tester);
    expect(told, hasLength(2), reason: 'on the screen');
    // A key that is still down when the window is back goes on with the same press.
    await repeat(tester);
    expect(told, hasLength(2));
    await up(tester);
  }, variant: repeating);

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
      line == 1
          ? await tester.sendKeyDownEvent(enter)
          : await tester.sendKeyRepeatEvent(enter);
      await tester.write('\n' * line);
      await tester.testTextInput.receiveAction(TextInputAction.newline);
      await tester.pump();
      expect(tester.shown.text, '\n' * line);
    }
    await tester.sendKeyUpEvent(enter);
    expect(tester.writing.told, hasLength(4));
  }, variant: repeating);
}
