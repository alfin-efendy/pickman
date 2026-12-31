// What a press that only leads to a control belongs to, and when it is decided: at the lift, for the control that
// stood there when it began. `leading_press_test.dart` has where it may go and end.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'text_stage.dart';

const _kinds = [
  PointerDeviceKind.touch,
  PointerDeviceKind.mouse,
  PointerDeviceKind.stylus,
];

/// Something with the text "Limit" that leads to the control with this focus node.
final _leading = <String, Widget Function(FocusNode focus, {bool disabled})>{
  'the label of a Field': (focus, {disabled = false}) => PmField(
    label: 'Limit',
    disabled: disabled,
    control: PmInput(value: '25', focusNode: focus),
  ),
  'a Label': (focus, {disabled = false}) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      PmLabel(text: 'Limit', control: focus, disabled: disabled),
      PmInput(label: 'Own', value: '25', focusNode: focus),
    ],
  ),
  'a text of an Input Group': (focus, {disabled = false}) => PmInputGroup(
    end: 'Limit',
    input: PmInput(
      label: 'Own',
      value: '25',
      focusNode: focus,
      disabled: disabled,
    ),
  ),
};

void main() {
  late FocusNode focus;
  setUp(() => focus = FocusNode());
  tearDown(() => focus.dispose());

  final text = find.text('Limit');

  Widget show(Widget child, {double top = 0}) => page(
    Align(
      alignment: Alignment.topCenter,
      child: Padding(
        padding: EdgeInsets.only(top: 100 + top),
        child: SizedBox(width: 300, child: child),
      ),
    ),
  );

  /// Lets go, and says whether that was a press. Afterwards nothing has the focus.
  Future<bool> letGo(WidgetTester tester, TestGesture pointer) async {
    await pointer.up();
    await tester.pump();
    final counts = focus.hasFocus;
    FocusManager.instance.primaryFocus!.unfocus();
    await tester.pump();
    return counts;
  }

  for (final MapEntry(key: name, value: make) in _leading.entries) {
    group('a press on $name', () {
      testWidgets('ends in silence when it is gone and the pointer goes on', (
        tester,
      ) async {
        for (final kind in _kinds) {
          await tester.pumpWidget(show(make(focus)));
          final pointer = await tester.startGesture(
            tester.getCenter(text),
            kind: kind,
          );
          await tester.pumpWidget(show(const SizedBox()));
          await pointer.moveBy(const Offset(40, 0));
          expect(tester.takeException(), isNull);
          await tester.pump();
          await pointer.up();
          await tester.pump();
          expect(tester.takeException(), isNull);
          expect(focus.hasFocus, isFalse);
        }
      });

      // Around it stands something that waits for a second tap, so the press is only won a while after the lift.
      Widget waiting(Widget child, List<String> told, {double top = 0}) => show(
        GestureDetector(onDoubleTap: () => told.add('double'), child: child),
        top: top,
      );

      testWidgets('counts by where it was let go, also when it is won later', (
        tester,
      ) async {
        // All that a press may end on.
        final whole = name == 'a text of an Input Group'
            ? find.byType(PmInputGroup)
            : text;
        for (final kind in _kinds) {
          final told = <String>[];
          await tester.pumpWidget(waiting(make(focus), told, top: 12));
          final place = tester.getRect(whole);
          final at = tester.getCenter(text);
          // Just above it, where it stands a frame later.
          var pointer = await tester.startGesture(at, kind: kind);
          await pointer.moveTo(Offset(at.dx, place.top - 2));
          await pointer.up();
          await tester.pumpWidget(waiting(make(focus), told));
          expect(tester.getRect(whole).top, place.top - 12);
          await tester.pump(kDoubleTapTimeout);
          expect(focus.hasFocus, isFalse, reason: 'let go beside it, $kind');

          await tester.pumpWidget(waiting(make(focus), told, top: 12));
          pointer = await tester.startGesture(at, kind: kind);
          await pointer.up();
          await tester.pump();
          expect(focus.hasFocus, isFalse, reason: 'nothing has won yet');
          await tester.pumpWidget(waiting(make(focus), told, top: 300));
          await tester.pump(kDoubleTapTimeout);
          expect(focus.hasFocus, isTrue, reason: 'let go on it, $kind');
          FocusManager.instance.primaryFocus!.unfocus();
          await tester.pumpWidget(const SizedBox());
          expect(told, isEmpty);
        }
      });

      testWidgets('is none when a second tap makes it another gesture', (
        tester,
      ) async {
        final told = <String>[];
        await tester.pumpWidget(waiting(make(focus), told));
        await tester.tap(text);
        await tester.pump(const Duration(milliseconds: 100));
        await tester.tap(text);
        await tester.pump(kDoubleTapTimeout * 2);
        expect(told, ['double']);
        expect(focus.hasFocus, isFalse);
        // The next one is a press again.
        await tester.tap(text);
        await tester.pump(kDoubleTapTimeout * 2);
        expect(focus.hasFocus, isTrue);
      });

      testWidgets('is lost when what it leads to is disabled or gone before it '
          'is won', (tester) async {
        for (final then in [
          () => make(focus, disabled: true),
          () => const SizedBox(),
        ]) {
          for (final isBack in [false, true]) {
            final told = <String>[];
            await tester.pumpWidget(waiting(make(focus), told));
            await tester.tap(text);
            await tester.pumpWidget(waiting(then(), told));
            if (isBack) await tester.pumpWidget(waiting(make(focus), told));
            await tester.pump(kDoubleTapTimeout);
            expect(tester.takeException(), isNull);
            expect(focus.hasFocus, isFalse);
            await tester.pumpWidget(const SizedBox());
          }
        }
      });

      testWidgets('leaves the tap to what stands around it while it leads to '
          'nothing', (tester) async {
        for (final kind in _kinds) {
          final told = <String>[];
          Widget at({required bool disabled}) => show(
            GestureDetector(
              onTap: () => told.add('around'),
              child: make(focus, disabled: disabled),
            ),
          );
          await tester.pumpWidget(at(disabled: true));
          await tester.tap(text, kind: kind);
          await tester.pump();
          expect(told, ['around']);
          // One that is enabled meanwhile makes no press of it.
          final pointer = await tester.startGesture(
            tester.getCenter(text),
            kind: kind,
          );
          await tester.pumpWidget(at(disabled: false));
          await pointer.up();
          await tester.pump();
          expect(told, ['around', 'around']);
          expect(focus.hasFocus, isFalse);
          // One that began on an enabled control is lost, not passed on, when that control is disabled.
          final held = await tester.startGesture(
            tester.getCenter(text),
            kind: kind,
          );
          await tester.pumpWidget(at(disabled: true));
          await tester.pumpWidget(at(disabled: false));
          await held.up();
          await tester.pump();
          expect(told, ['around', 'around']);
          expect(focus.hasFocus, isFalse);
          // And one that leads somewhere keeps the tap.
          await tester.tap(text, kind: kind);
          await tester.pump();
          expect(told, ['around', 'around']);
          expect(focus.hasFocus, isTrue);
          await tester.pumpWidget(const SizedBox());
        }
      });
    });
  }

  group('a tap goes to what the application has around', () {
    for (final (name, child) in <(String, Widget Function(FocusNode))>[
      ('a Label that names nothing', (_) => const PmLabel(text: 'Limit')),
      (
        'a Label whose control is not there',
        (focus) => PmLabel(text: 'Limit', control: focus),
      ),
      (
        'a Label whose control is disabled',
        (focus) => Column(
          // Out of the press area of the Switch.
          spacing: 20,
          children: [
            PmLabel(text: 'Limit', control: focus),
            PmSwitch(label: 'Own', focusNode: focus, disabled: true),
          ],
        ),
      ),
      (
        'a Field whose control is disabled',
        (focus) => PmField(
          label: 'Limit',
          control: PmInput(focusNode: focus, disabled: true),
        ),
      ),
      (
        'a Field without a control of the kit',
        (_) => const PmField(label: 'Limit', control: SizedBox(height: 40)),
      ),
      (
        'a group in a disabled Field',
        (focus) => PmField(
          label: 'Name',
          disabled: true,
          control: PmInputGroup(
            end: 'Limit',
            input: PmInput(focusNode: focus),
          ),
        ),
      ),
    ]) {
      testWidgets(name, (tester) async {
        var taps = 0;
        await tester.pumpWidget(
          show(GestureDetector(onTap: () => taps++, child: child(focus))),
        );
        await tester.tap(text);
        await tester.pump();
        expect(taps, 1);
        expect(focus.hasFocus, isFalse);
      });
    }
  });

  group('a press belongs to the control and not to its focus node:', () {
    Widget labelled(Widget control, {required bool isInField, Key? key}) =>
        show(
          isInField
              ? PmField(key: key, label: 'Limit', control: control)
              : Column(
                  children: [
                    PmLabel(key: key, text: 'Limit', control: focus),
                    control,
                  ],
                ),
        );

    for (final isInField in [false, true]) {
      final place = isInField ? 'the label of a Field' : 'a Label';
      testWidgets('$place loses it to one with another key', (tester) async {
        for (final isCheckbox in [false, true]) {
          final told = <String>[];
          Widget at(String key) => labelled(
            isCheckbox
                ? PmCheckbox(
                    key: ValueKey(key),
                    label: 'Own',
                    focusNode: focus,
                    onCheckedChange: (_) => told.add(key),
                  )
                : PmSwitch(
                    key: ValueKey(key),
                    label: 'Own',
                    focusNode: focus,
                    onCheckedChange: (_) => told.add(key),
                  ),
            isInField: isInField,
          );
          await tester.pumpWidget(at('one'));
          var pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(at('two'));
          expect(await letGo(tester, pointer), isFalse);
          expect(told, isEmpty);
          // Nor when there was another one for a moment.
          pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(at('one'));
          await tester.pumpWidget(at('two'));
          expect(await letGo(tester, pointer), isFalse);
          expect(told, isEmpty);
          await tester.tap(text);
          await tester.pumpAndSettle();
          expect(told, ['two']);
          await tester.pumpWidget(const SizedBox());
        }
      });

      testWidgets('$place loses it to one of another kind', (tester) async {
        final told = <String>[];
        await tester.pumpWidget(
          labelled(PmInput(focusNode: focus), isInField: isInField),
        );
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(
          labelled(
            PmSwitch(
              label: 'Own',
              focusNode: focus,
              onCheckedChange: (_) => told.add('switch'),
            ),
            isInField: isInField,
          ),
        );
        expect(await letGo(tester, pointer), isFalse);
        expect(told, isEmpty);
      });

      testWidgets('$place keeps it when the same one is built again', (
        tester,
      ) async {
        final told = <bool>[];
        Widget at({required bool checked}) => labelled(
          PmSwitch(
            label: 'Own',
            checked: checked,
            focusNode: focus,
            onCheckedChange: told.add,
          ),
          isInField: isInField,
        );
        await tester.pumpWidget(at(checked: false));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(at(checked: true));
        expect(await letGo(tester, pointer), isTrue);
        expect(told, [false]);
        await tester.pumpAndSettle();
      });

      testWidgets('$place keeps it when another entry of a group is chosen', (
        tester,
      ) async {
        Widget at(String value) => labelled(
          PmRadioGroup(
            items: const [
              PmRadioGroupItem(value: 'a', label: 'One'),
              PmRadioGroupItem(value: 'b', label: 'Two'),
            ],
            value: value,
            focusNode: focus,
          ),
          isInField: isInField,
        );
        await tester.pumpWidget(at('a'));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(at('b'));
        expect(await letGo(tester, pointer), isTrue);
      });
    }

    testWidgets(
      'a Label keeps a press when the same Switch gets a new focus node',
      (tester) async {
        final next = FocusNode();
        addTearDown(next.dispose);
        final told = <FocusNode>[];
        Widget at(FocusNode node) => show(
          Column(
            // Outside the press area of the Switch itself.
            spacing: 20,
            children: [
              PmLabel(text: 'Limit', control: node),
              PmSwitch(
                label: 'Own',
                focusNode: node,
                onCheckedChange: (_) => told.add(node),
              ),
            ],
          ),
        );
        await tester.pumpWidget(at(focus));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(at(next));
        await pointer.up();
        await tester.pump();
        expect(told, [next]);
        expect(next.hasFocus, isTrue);
        expect(focus.hasFocus, isFalse);
      },
    );

    testWidgets('a Label without a key loses it when that has another text', (
      tester,
    ) async {
      for (final key in [null, const ValueKey('limit')]) {
        Widget at(String label) => show(
          Column(
            children: [
              PmLabel(key: key, text: label, control: focus),
              PmInput(focusNode: focus),
            ],
          ),
        );
        await tester.pumpWidget(at('Limit'));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(at('Limits'));
        expect(await letGo(tester, pointer), key != null);
        await tester.pumpWidget(const SizedBox());
      }
    });

    for (final (kind, make, changes)
        in <(String, Widget Function(Key?, String, VoidCallback), bool)>[
          (
            'Switch',
            (key, label, tell) => PmSwitch(
              key: key,
              label: label,
              focusNode: focus,
              onCheckedChange: (_) => tell(),
            ),
            true,
          ),
          (
            'Checkbox',
            (key, label, tell) => PmCheckbox(
              key: key,
              label: label,
              focusNode: focus,
              onCheckedChange: (_) => tell(),
            ),
            true,
          ),
          (
            'Toggle',
            (key, label, _) =>
                PmToggle(key: key, label: label, focusNode: focus),
            false,
          ),
          (
            'Button',
            (key, label, _) =>
                PmButton(key: key, label: label, focusNode: focus),
            false,
          ),
        ]) {
      testWidgets('a Field loses it when its $kind has no key and then another '
          'name of its own', (tester) async {
        for (final (fieldKey, key) in [
          (null, null),
          (null, const ValueKey('own')),
          (const ValueKey('field'), null),
        ]) {
          final told = <String>[];
          Widget at(String own) => labelled(
            Builder(builder: (_) => make(key, own, () => told.add(own))),
            isInField: true,
            key: fieldKey,
          );
          await tester.pumpWidget(at('One'));
          final pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(at('Two'));
          final isSame = fieldKey != null || key != null;
          expect(await letGo(tester, pointer), isSame);
          expect(told, [if (isSame && changes) 'Two']);
          await tester.pumpAndSettle();
          await tester.pumpWidget(const SizedBox());
        }
      });
    }
  });

  group('a press on a text of a group belongs to the Input by the name that is '
      'announced, unless there is a key:', () {
    const same = ValueKey('same');
    for (final (name, make) in <(String, Widget Function(String name, Key?))>[
      (
        'that of its Field, which has the key',
        (name, key) => PmField(
          key: key,
          label: name,
          control: PmInputGroup(
            end: 'Limit',
            input: PmInput(focusNode: focus),
          ),
        ),
      ),
      (
        'that of its Field, and the Input has the key',
        (name, key) => PmField(
          label: name,
          control: PmInputGroup(
            end: 'Limit',
            input: PmInput(key: key, label: 'Own', focusNode: focus),
          ),
        ),
      ),
      (
        'its own, in a Builder',
        (name, key) => PmInputGroup(
          end: 'Limit',
          input: Builder(
            builder: (_) => PmInput(key: key, label: name, focusNode: focus),
          ),
        ),
      ),
      (
        'its own, in several wrappers of which one has the key',
        (name, key) => PmInputGroup(
          end: 'Limit',
          input: Padding(
            key: key,
            padding: EdgeInsets.zero,
            child: Center(
              child: Builder(
                builder: (_) => PmInput(label: name, focusNode: focus),
              ),
            ),
          ),
        ),
      ),
      (
        'its own, and the group has the key',
        (name, key) => PmInputGroup(
          key: key,
          end: 'Limit',
          input: PmInput(label: name, focusNode: focus),
        ),
      ),
      (
        'that of a Label elsewhere, and the Input has the key',
        (name, key) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmLabel(text: name, control: focus),
            PmInputGroup(
              end: 'Limit',
              input: PmInput(key: key, focusNode: focus),
            ),
          ],
        ),
      ),
    ]) {
      testWidgets(name, (tester) async {
        for (final key in [null, same]) {
          await tester.pumpWidget(show(make('Row 1', key)));
          await tester.pump();
          var pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(show(make('Row 2', key)));
          expect(await letGo(tester, pointer), key != null);
          // What stays the same one goes on.
          pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(show(make('Row 2', key)));
          expect(await letGo(tester, pointer), isTrue);
          await tester.pumpWidget(const SizedBox());
        }
      });
    }

    testWidgets('and never by one that its Field hides', (tester) async {
      Widget at(String own) => show(
        PmField(
          label: 'Name',
          control: PmInputGroup(
            end: 'Limit',
            input: PmInput(label: own, focusNode: focus),
          ),
        ),
      );
      await tester.pumpWidget(at('One'));
      final pointer = await tester.startGesture(tester.getCenter(text));
      await tester.pumpWidget(at('Two'));
      expect(await letGo(tester, pointer), isTrue);
    });
  });

  group('in a part of the page whose text can be selected', () {
    late List<String> selected;
    setUp(() => selected = []);

    Widget at(Widget child) => show(
      SelectableRegion(
        selectionControls: emptyTextSelectionControls,
        onSelectionChanged: (content) => selected.add(content?.plainText ?? ''),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [const Text('Before'), child, const Text('Behind')],
        ),
      ),
    );
    Widget grouped() => PmInputGroup(
      start: 'USD',
      startIcon: const Text('sign'),
      end: 'Limit',
      input: PmInput(label: 'Own', value: 'one two', focusNode: focus),
    );

    for (final kind in _kinds) {
      testWidgets('no text and no icon of a group is, ${kind.name}', (
        tester,
      ) async {
        await tester.pumpWidget(at(grouped()));
        for (final from in ['USD', 'sign', 'Limit']) {
          final Rect(:centerLeft, :centerRight) = tester.getRect(
            find.text(from),
          );
          final pointer = await tester.startGesture(
            centerLeft + const Offset(1, 0),
            kind: kind,
          );
          if (kind != PointerDeviceKind.mouse) {
            await tester.pump(kLongPressTimeout * 2);
          }
          for (var step = 1; step <= 6; step++) {
            await pointer.moveTo(
              Offset.lerp(centerLeft, centerRight, step / 7)!,
            );
            await tester.pump();
          }
          await pointer.up();
          await tester.pump();
          // A long press selects the nearest text of the page, as one on an empty place does.
          expect(
            selected.where((text) => !'Before'.contains(text)),
            isEmpty,
            reason: from,
          );
        }
        // A tap still leads to the Input, whose text can be selected as ever.
        await tester.tap(text, kind: kind);
        await tester.pump();
        expect(focus.hasFocus, isTrue);
        await tester.pump(kDoubleTapTimeout);
        await tester.tapAt(tester.letterAt(1), kind: kind);
        await tester.pump(const Duration(milliseconds: 50));
        await tester.tapAt(tester.letterAt(1), kind: kind);
        await tester.pump(kDoubleTapTimeout);
        expect(
          tester.shown.selection,
          const TextSelection(baseOffset: 0, extentOffset: 3),
        );
      });
    }

    testWidgets('and all of the page is selected without them', (tester) async {
      await tester.pumpWidget(at(grouped()));
      final pointer = await tester.startGesture(
        tester.getTopLeft(find.text('Before')) + const Offset(1, 1),
        kind: PointerDeviceKind.mouse,
      );
      for (final to in ['USD', 'Limit', 'Behind']) {
        await pointer.moveTo(
          tester.getBottomRight(find.text(to)) - const Offset(1, 1),
        );
        await tester.pump();
      }
      await pointer.up();
      await tester.pump();
      expect(selected.last, startsWith('Before'));
      expect(selected.last, contains('Behin'));
      for (final own in ['USD', 'sign', 'Limit']) {
        expect(selected.last, isNot(contains(own)));
      }
    });
  });
}
