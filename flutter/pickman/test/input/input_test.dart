// What the cases of design/components/input.json cannot say. What an Input shares with a Textarea stands in
// test/shared/editable_field_test.dart.

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart';

final control = find.byType(PmInput);

/// An Input "Name" whose application takes every change.
Widget name({
  String start = '',
  PmInputKind kind = PmInputKind.text,
  VoidCallback? onSubmit,
  FocusNode? focusNode,
}) => Writing(
  start: start,
  (value, onValueChange) => PmInput(
    label: 'Name',
    value: value,
    onValueChange: onValueChange,
    kind: kind,
    onSubmit: onSubmit,
    focusNode: focusNode,
  ),
);

Widget scaled(double by, Widget child) => Builder(
  builder: (context) => MediaQuery(
    data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(by)),
    child: child,
  ),
);

void main() {
  testWidgets('it is 48 high and as wide as its parent allows', (tester) async {
    await tester.pumpWidget(
      page(const SizedBox(width: 300, child: PmInput(label: 'Name'))),
    );
    expect(tester.getSize(control), const Size(300, 48));
    expect(
      drawnBy(control).single.shape.outerRect,
      const Rect.fromLTRB(0.5, 0.5, 299.5, 47.5),
    );
  });

  testWidgets('it is 208 wide where the parent sets no limit', (tester) async {
    await tester.pumpWidget(
      page(const UnconstrainedBox(child: PmInput(label: 'Name'))),
    );
    expect(tester.getSize(control), const Size(208, 48));
  });

  testWidgets('it grows only when its text needs the room', (tester) async {
    await tester.pumpWidget(page(scaled(2, name(start: 'Alfina'))));
    expect(tester.getSize(find.byType(EditableText)).height, 2 * line);
    expect(tester.getSize(control).height, 48);
    await tester.pumpWidget(page(scaled(3, name(start: 'Alfina'))));
    expect(tester.getSize(control).height, 3 * line);
  });

  group('its keyboard', () {
    // What an Android phone makes of it stands in TextInputPlugin.inputTypeFromTextInputType, and an iPhone in
    // configureWithDictionary of FlutterTextInputPlugin. On Android, a text without suggestions gets the
    // keyboard of a password that can be seen, in place of the one for an address: only a password may ask
    // for none.
    for (final (kind, type) in [
      (PmInputKind.text, TextInputType.text),
      (PmInputKind.password, TextInputType.text),
      (PmInputKind.email, TextInputType.emailAddress),
      (PmInputKind.url, TextInputType.url),
      (PmInputKind.search, TextInputType.text),
      (PmInputKind.tel, TextInputType.phone),
      (
        PmInputKind.decimal,
        const TextInputType.numberWithOptions(decimal: true),
      ),
    ]) {
      testWidgets('is the one for ${kind.name}', (tester) async {
        await tester.pumpWidget(page(name(kind: kind)));
        await tester.tap(control);
        await tester.pump();
        expect(tester.testTextInput.isVisible, isTrue);
        final isPassword = kind == PmInputKind.password;
        expect(
          tester.testTextInput.setClientArgs,
          request(
            type: type,
            action: kind == PmInputKind.search
                ? TextInputAction.search
                : TextInputAction.done,
            isCorrected: kind == PmInputKind.text || kind == PmInputKind.search,
            isSuggested: !isPassword,
            isObscured: isPassword,
          ),
        );
      });
    }

    testWidgets('leaves the dashes and the quotes of a command alone', (
      tester,
    ) async {
      await tester.pumpWidget(page(const PmInput(label: 'It', mono: true)));
      await tester.tap(control);
      await tester.pump();
      expect(
        tester.testTextInput.setClientArgs,
        request(type: TextInputType.text, isCorrected: false),
      );
    });

    testWidgets('leaves a decimal as it was typed', (tester) async {
      await tester.pumpWidget(page(name(kind: PmInputKind.decimal)));
      await tester.tap(control);
      await tester.pump();
      for (final text in ['1', '1,', '1,5']) {
        await tester.write(text);
      }
      expect(tester.writing.told, ['1', '1,', '1,5']);
      expect(tester.shown.text, '1,5');
    });
  });

  group('another kind while it has the focus', () {
    /// What the system is told, and by which number it knows the field.
    List<(String, Object?)> toldTo(WidgetTester tester) => [
      for (final call in tester.testTextInput.log)
        if (call.method == 'TextInput.setClient')
          (call.method, (call.arguments as List<Object?>)[0])
        else if (call.method != 'TextInput.updateConfig')
          (call.method, null),
    ];

    for (final (kind, asked) in [
      (
        PmInputKind.search,
        request(type: TextInputType.text, action: TextInputAction.search),
      ),
      (
        PmInputKind.decimal,
        request(
          type: const TextInputType.numberWithOptions(decimal: true),
          isCorrected: false,
        ),
      ),
      (
        PmInputKind.password,
        request(
          type: TextInputType.text,
          isCorrected: false,
          isSuggested: false,
          isObscured: true,
        ),
      ),
    ]) {
      testWidgets(
        'asks for the keyboard for ${kind.name}, and all else stays',
        (tester) async {
          final focus = FocusNode();
          addTearDown(focus.dispose);
          await tester.pumpWidget(page(name(start: '12 34', focusNode: focus)));
          await tester.tap(control);
          await tester.pump(kDoubleTapTimeout);
          const selection = TextSelection(baseOffset: 1, extentOffset: 4);
          tester.editable.userUpdateTextEditingValue(
            tester.shown.copyWith(selection: selection),
            SelectionChangedCause.keyboard,
          );
          await tester.pump();
          final client = toldTo(tester).lastWhere((one) => one.$2 != null).$2;
          var changes = 0;
          focus.addListener(() => changes++);
          tester.testTextInput.log.clear();

          await tester.pumpWidget(
            page(name(start: '12 34', focusNode: focus, kind: kind)),
          );
          await tester.pumpAndSettle();
          final told = toldTo(tester);
          // An Android phone reads the kind only from a new client, and an iPhone all but the dots.
          final last = told.lastIndexWhere(
            (one) => one.$1 == 'TextInput.setClient',
          );
          expect(last, isNonNegative, reason: 'no new client in $told');
          expect(told[last].$2, isNot(client));
          expect(tester.testTextInput.setClientArgs, asked);
          // It gets the text and is shown, and nothing hides it on the way.
          final after = [for (final one in told.skip(last)) one.$1];
          expect(
            after,
            containsAllInOrder(['TextInput.setEditingState', 'TextInput.show']),
          );
          expect([
            for (final one in told) one.$1,
          ], isNot(contains('TextInput.hide')));
          final state = tester.testTextInput.editingState!;
          expect(state['text'], '12 34');
          expect(state['selectionBase'], 1);
          expect(state['selectionExtent'], 4);

          expect(focus.hasFocus, isTrue);
          expect(changes, 0);
          expect(tester.shown.selection, selection);
          expect(tester.writing.told, isEmpty);
          expect(tester.testTextInput.isVisible, isTrue);
          await tester.write('5');
          expect(tester.writing.told, ['5']);
        },
        variant: TargetPlatformVariant.all(),
      );
    }

    for (final fixed in [false, true]) {
      testWidgets(
        'a new password never reaches the old keyboard, readOnly: $fixed',
        (tester) async {
          final node = FocusNode();
          addTearDown(node.dispose);
          Widget field({required bool password}) => page(
            PmInput(
              label: 'Name',
              kind: password ? PmInputKind.password : PmInputKind.text,
              focusNode: password ? node : null,
              value: password ? 'new secret' : 'ordinary',
              readOnly: password && fixed,
            ),
          );
          await tester.pumpWidget(field(password: false));
          await tester.tap(control);
          await tester.pumpAndSettle();
          expect(
            tester.testTextInput.setClientArgs!['enableSuggestions'],
            isTrue,
          );
          tester.testTextInput.log.clear();
          await tester.pumpWidget(field(password: true));
          await tester.pumpAndSettle();
          var safe = false;
          for (final call in tester.testTextInput.log) {
            if (call.method == 'TextInput.setClient') {
              final config = (call.arguments as List<Object?>).last! as Map;
              safe =
                  config['obscureText'] == true &&
                  config['enableSuggestions'] == false &&
                  config['enableIMEPersonalizedLearning'] == false;
            } else if (call.method == 'TextInput.clearClient') {
              safe = false;
            }
            if (!safe) {
              expect(
                '${call.arguments}',
                isNot(contains('new secret')),
                reason: call.method,
              );
            }
          }
          expect(node.hasPrimaryFocus, isTrue);
          expect(tester.shown.text, 'new secret');
          if (!fixed) {
            expect(safe, isTrue);
            expect(tester.testTextInput.editingState!['text'], 'new secret');
          }
        },
        variant: TargetPlatformVariant.mobile(),
      );
    }

    testWidgets('ends a composition, which the old keyboard made', (
      tester,
    ) async {
      await tester.pumpWidget(page(name()));
      await tester.tap(control);
      await tester.pump();
      await tester.write('kes', composing: const TextRange(start: 0, end: 3));
      await tester.pumpWidget(page(name(kind: PmInputKind.password)));
      await tester.pump();
      expect(tester.shown.text, 'kes');
      expect(tester.shown.composing, TextRange.empty);
      expect(tester.testTextInput.editingState!['composingBase'], -1);
    });

    testWidgets('of a command corrects nothing any more', (tester) async {
      Widget show({required bool mono}) =>
          page(PmInput(label: 'Name', mono: mono));
      await tester.pumpWidget(show(mono: false));
      await tester.tap(control);
      await tester.pump();
      tester.testTextInput.log.clear();
      await tester.pumpWidget(show(mono: true));
      await tester.pump();
      expect([
        for (final (method, _) in toldTo(tester)) method,
      ], contains('TextInput.setClient'));
      expect(
        tester.testTextInput.setClientArgs,
        request(type: TextInputType.text, isCorrected: false),
      );
    });

    testWidgets('asks for no keyboard while it is read only', (tester) async {
      Widget show(PmInputKind kind) =>
          page(PmInput(label: 'Name', kind: kind, readOnly: true));
      await tester.pumpWidget(show(PmInputKind.text));
      await tester.tap(control);
      await tester.pump();
      await tester.pumpWidget(show(PmInputKind.password));
      await tester.pump();
      expect(tester.testTextInput.hasAnyClients, isFalse);
      expect(tester.testTextInput.log, isEmpty);
    });

    testWidgets('without the focus asks for nothing', (tester) async {
      await tester.pumpWidget(page(name()));
      await tester.pumpWidget(page(name(kind: PmInputKind.password)));
      await tester.pump();
      expect(tester.testTextInput.log, isEmpty);
    });
  });

  testWidgets('a password shows dots and is announced without its letters', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      page(name(start: 'secret', kind: PmInputKind.password)),
    );
    final dots = '•' * 'secret'.length;
    expect(tester.editable.renderEditable.text!.toPlainText(), dots);
    final data = announcedAs(tester, 'Name');
    expect(data.flagsCollection.isTextField, isTrue);
    expect(data.flagsCollection.isObscured, isTrue);
    expect(data.value, dots);
    for (final node in allAnnounced(tester)) {
      expect('${node.getSemanticsData()}', isNot(contains('secret')));
    }
    semantics.dispose();
  });

  group('Enter', () {
    late int submits;
    setUp(() => submits = 0);

    Future<void> begin(WidgetTester tester, {FocusNode? focusNode}) async {
      await tester.pumpWidget(
        page(name(onSubmit: () => submits++, focusNode: focusNode)),
      );
      await tester.tap(control);
      await tester.pump();
    }

    /// How often an Enter submits that arrives while a word is in composition. The user decided on 2026-12-30:
    /// once on a phone, where a keyboard such as Gboard keeps ordinary words in composition, and not at all on
    /// a computer, where it only ends the composition.
    int whileComposing() =>
        TargetPlatformVariant.mobile().values.contains(defaultTargetPlatform)
        ? 1
        : 0;

    testWidgets('behind a word in composition submits on a phone only', (
      tester,
    ) async {
      await begin(tester);
      await tester.write('かな', composing: const TextRange(start: 0, end: 2));
      await tester.enter();
      expect(submits, whileComposing());
      expect(tester.shown.text, 'かな');
      expect(tester.shown.composing, TextRange.empty);
      // The next one is meant everywhere.
      submits = 0;
      await tester.enter();
      expect(submits, 1);
      expect(tester.writing.told, ['かな']);
    }, variant: TargetPlatformVariant.all());

    testWidgets('that an input method takes for itself does not submit', (
      tester,
    ) async {
      await begin(tester);
      await tester.write('かな', composing: const TextRange(start: 0, end: 2));
      // It keeps the key, and gives the text that it has made.
      await tester.write('仮名');
      expect(submits, 0);
      await tester.enter();
      expect(submits, 1);
      expect(tester.writing.told, ['かな', '仮名']);
    }, variant: TargetPlatformVariant.all());

    /// How often the keyboard was put away.
    int hides(WidgetTester tester) => tester.testTextInput.log
        .where((call) => call.method == 'TextInput.hide')
        .length;

    // FlutterTextInputPlugin.mm answers a hide: the view gives up its place, and FlutterEngine.mm sends
    // onConnectionClosed, on which Flutter takes the focus away. TextInputPlugin.java answers nothing.
    testWidgets('puts the keyboard of a phone away, with which an iPhone takes '
        'the focus', (tester) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await begin(tester, focusNode: focus);
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.enter();
      expect(submits, 1);
      expect(hides(tester), 1);
      expect(tester.testTextInput.isVisible, isFalse);
      // The kit itself leaves the focus alone.
      expect(focus.hasFocus, isTrue);
      final isIPhone = defaultTargetPlatform == TargetPlatform.iOS;
      if (isIPhone) {
        tester.testTextInput.closeConnection();
        await tester.pumpAndSettle();
      }
      expect(focus.hasFocus, !isIPhone);
      expect(frameOf(control).line.width, isIPhone ? 1 : 2);

      await tester.pump(kDoubleTapTimeout);
      await tester.tap(control);
      await tester.pump();
      expect(focus.hasFocus, isTrue);
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.write('more');
      expect(tester.writing.told, ['more']);
    }, variant: TargetPlatformVariant.mobile());

    testWidgets('submits and says so when the keyboard does not go', (
      tester,
    ) async {
      await begin(tester);
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.textInput,
        (call) async => call.method == 'TextInput.hide'
            ? throw PlatformException(code: 'gone', message: 'no window')
            : null,
      );
      final errors = <FlutterErrorDetails>[];
      final report = FlutterError.onError;
      FlutterError.onError = errors.add;
      await tester.enter();
      await tester.pump();
      FlutterError.onError = report;
      // Flutter hides the keyboard itself when the field goes.
      tester.testTextInput.register();
      expect(submits, 1);
      expect(errors, hasLength(1));
      expect(errors.single.exception, isA<PlatformException>());
      expect('${errors.single.context}', contains('keyboard'));
    }, variant: TargetPlatformVariant.mobile());

    testWidgets('that only ends a composition puts nothing away', (
      tester,
    ) async {
      await begin(tester);
      await tester.write('かな', composing: const TextRange(start: 0, end: 2));
      await tester.enter();
      // One that submits puts the keyboard of a phone away, and a computer has none.
      expect(hides(tester), whileComposing());
      expect(tester.testTextInput.isVisible, whileComposing() == 0);
    }, variant: TargetPlatformVariant.all());

    testWidgets('keeps the focus on a computer too', (tester) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await begin(tester, focusNode: focus);
      await tester.enter();
      await tester.enter();
      expect(submits, 2);
      expect(focus.hasFocus, isTrue);
    }, variant: TargetPlatformVariant.desktop());
  });

  group('a text with line ends', () {
    testWidgets('is pasted with a space for each', (tester) async {
      await tester.pumpWidget(page(name(start: 'on ')));
      tester.clipboard('one\ntwo\r\nthree\rfour');
      await tab(tester);
      await tester.strike(
        LogicalKeyboardKey.keyV,
        holding: LogicalKeyboardKey.controlLeft,
      );
      expect(tester.writing.told, ['on one two three four']);
      expect(tester.shown.text, 'on one two three four');
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 21));
    });

    testWidgets('that the application sets is shown in one line', (
      tester,
    ) async {
      await tester.pumpWidget(page(name(start: 'one\ntwo')));
      await tester.pumpAndSettle();
      expect(tester.shown.text, 'one two');
      expect(tester.writing.told, isEmpty);
    });
  });

  testWidgets('a long press keeps its first word when the text scrolls', (
    tester,
  ) async {
    // Five letters are in view: 102 less the padding of 16 on both sides.
    await tester.pumpWidget(
      page(SizedBox(width: 102, child: name(start: 'ab cd ef gh ij kl'))),
    );
    await tester.tapAt(tester.letterAt(0.2));
    await tester.pump(const Duration(seconds: 1));
    final editable = tester.editable.renderEditable;
    expect(editable.offset.pixels, 0);
    final finger = await tester.startGesture(tester.letterAt(0.5));
    await tester.pump(kLongPressTimeout + ms50);
    expect(tester.selected, 'ab');
    // Beside what is in view, where each word that comes in is taken too.
    await finger.moveTo(tester.letterAt(6));
    for (var step = 0; step < 12; step++) {
      await finger.moveBy(Offset(step.isEven ? 1 : -1, 0));
      await tester.pump(const Duration(milliseconds: 150));
    }
    expect(editable.offset.pixels, greaterThan(3 * letter));
    expect(tester.shown.selection.baseOffset, 0);
    expect(tester.shown.selection.extentOffset, greaterThan(7));
    await finger.up();
    await tester.pumpAndSettle();
    expect(tester.shown.selection.baseOffset, 0);
  }, variant: TargetPlatformVariant.all());

  testWidgets('a long text is cut by the padding at both ends', (tester) async {
    await tester.pumpWidget(
      page(SizedBox(width: 200, child: name(start: 'a' * 40))),
    );
    await tab(tester);
    await tester.strike(LogicalKeyboardKey.end);
    for (var step = 0; step < 20; step++) {
      await tester.strike(LogicalKeyboardKey.arrowLeft);
    }
    await tester.pumpAndSettle();
    final shown = await shownBy(tester);
    final place = tester.getRect(control);
    // Beside the focus line, which is 2 wide.
    final before = Rect.fromLTWH(place.left + 3, place.center.dy - 5, 13, 10);
    final behind = Rect.fromLTWH(place.right - 16, place.center.dy - 5, 13, 10);
    expect(shown.within(before), {light.background});
    expect(shown.within(behind), {light.background});
    expect(shown.within(before.translate(16, 0)), contains(light.foreground));
    expect(shown.within(behind.translate(-16, 0)), contains(light.foreground));
  });
}
