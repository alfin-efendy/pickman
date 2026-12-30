// What the cases of design/components/input.json cannot say. What an Input shares with a Textarea stands in
// test/shared/editable_field_test.dart.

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
    for (final (kind, type, action) in [
      (PmInputKind.text, TextInputType.text, TextInputAction.done),
      (PmInputKind.password, TextInputType.text, TextInputAction.done),
      (PmInputKind.email, TextInputType.emailAddress, TextInputAction.done),
      (PmInputKind.url, TextInputType.url, TextInputAction.done),
      (PmInputKind.search, TextInputType.text, TextInputAction.search),
      (PmInputKind.tel, TextInputType.phone, TextInputAction.done),
      (
        PmInputKind.decimal,
        const TextInputType.numberWithOptions(decimal: true),
        TextInputAction.done,
      ),
    ]) {
      testWidgets('is the one for ${kind.name}', (tester) async {
        await tester.pumpWidget(page(name(kind: kind)));
        await tester.tap(control);
        await tester.pump();
        expect(tester.testTextInput.isVisible, isTrue);
        final asked = tester.testTextInput.setClientArgs!;
        expect(asked['inputType'], type.toJson());
        expect(asked['inputAction'], '$action');
      });
    }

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

    for (final (kind, helps) in [
      (PmInputKind.text, true),
      (PmInputKind.password, false),
    ]) {
      testWidgets(
        '${helps ? 'corrects and suggests' : 'neither corrects nor suggests'} '
        'for ${kind.name}',
        (tester) async {
          await tester.pumpWidget(page(name(kind: kind)));
          await tester.tap(control);
          await tester.pump();
          final asked = tester.testTextInput.setClientArgs!;
          expect(asked['obscureText'], !helps);
          expect(asked['autocorrect'], helps);
          expect(asked['enableSuggestions'], helps);
          expect(asked['enableIMEPersonalizedLearning'], helps);
        },
      );
    }

    testWidgets('leaves the dashes and the quotes of a command alone', (
      tester,
    ) async {
      await tester.pumpWidget(page(const PmInput(label: 'It', mono: true)));
      await tester.tap(control);
      await tester.pump();
      final asked = tester.testTextInput.setClientArgs!;
      expect(asked['smartDashesType'], '${SmartDashesType.disabled.index}');
      expect(asked['smartQuotesType'], '${SmartQuotesType.disabled.index}');
      expect(asked['autocorrect'], isFalse);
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

    testWidgets(
      'that ends a composition does not submit, and the next one does so once',
      (tester) async {
        await begin(tester);
        await tester.write('かな', composing: const TextRange(start: 0, end: 2));
        await tester.enter();
        expect(submits, 0);
        expect(tester.shown.text, 'かな');
        expect(tester.shown.composing, TextRange.empty);
        await tester.enter();
        expect(submits, 1);
        expect(tester.writing.told, ['かな']);
      },
      variant: TargetPlatformVariant.desktop(),
    );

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

    // Gboard keeps the word at the caret in composition in every language, and its Enter is always meant.
    testWidgets(
      'on the keyboard of a phone submits also behind a word in work',
      (tester) async {
        await begin(tester);
        await tester.write('kes', composing: const TextRange(start: 0, end: 3));
        await tester.enter();
        expect(submits, 1);
        expect(tester.shown.composing, TextRange.empty);
      },
      variant: TargetPlatformVariant.mobile(),
    );

    testWidgets('puts the keyboard of a phone away and leaves the focus', (
      tester,
    ) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await begin(tester, focusNode: focus);
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.enter();
      expect(tester.testTextInput.isVisible, isFalse);
      expect(focus.hasFocus, isTrue);
      await tester.pump(kDoubleTapTimeout);
      await tester.tap(control);
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.write('more');
      expect(tester.writing.told, ['more']);
    }, variant: TargetPlatformVariant.mobile());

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
