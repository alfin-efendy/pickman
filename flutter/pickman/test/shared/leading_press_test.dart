// A press that only leads to a control: on the label of a Field, on a Label, and beside the text of an Input
// Group. It counts where it ends, however far the pointer went in between, as a press on a Button does.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart' show BoxIcon;
import 'text_stage.dart';

const _icon = BoxIcon(key: ValueKey('icon'));

/// Something with the text "Limit" that leads to the control with [focus]. [key] is that of the control.
typedef _Make = Widget Function(FocusNode focus, {bool disabled, Key? key});

final _leading = <String, _Make>{
  'the label of a Field': (focus, {disabled = false, key}) => PmField(
    label: 'Limit',
    disabled: disabled,
    control: PmInput(key: key, value: '25', focusNode: focus),
  ),
  'a Label': (focus, {disabled = false, key}) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      PmLabel(text: 'Limit', control: focus, disabled: disabled),
      PmInput(key: key, label: 'Own', value: '25', focusNode: focus),
    ],
  ),
  'a text of an Input Group': (focus, {disabled = false, key}) => PmInputGroup(
    end: 'Limit',
    input: PmInput(
      key: key,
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

  Widget show(
    Widget child, {
    double top = 0,
    TextDirection direction = TextDirection.ltr,
  }) => page(
    Padding(
      padding: EdgeInsets.only(top: top),
      child: SizedBox(width: 300, child: child),
    ),
    direction: direction,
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
      for (final kind in [
        PointerDeviceKind.touch,
        PointerDeviceKind.mouse,
        PointerDeviceKind.stylus,
      ]) {
        testWidgets('counts from its one end to the other, ${kind.name}', (
          tester,
        ) async {
          for (final direction in TextDirection.values) {
            await tester.pumpWidget(show(make(focus), direction: direction));
            final Rect(:centerLeft, :centerRight, :width) = tester.getRect(
              text,
            );
            expect(width, greaterThan(50));
            final left = centerLeft + const Offset(2, 0);
            final right = centerRight - const Offset(2, 0);
            for (final (from, to) in [(left, right), (right, left)]) {
              final pointer = await tester.startGesture(from, kind: kind);
              await pointer.moveTo(Offset.lerp(from, to, 0.5)!);
              await pointer.moveTo(to);
              expect(await letGo(tester, pointer), isTrue);
            }
          }
        });
      }

      testWidgets('counts after a while, and after a way out and back', (
        tester,
      ) async {
        await tester.pumpWidget(show(make(focus)));
        final place = tester.getRect(text);
        final pointer = await tester.startGesture(place.center);
        await tester.pump(kLongPressTimeout * 2);
        await pointer.moveTo(place.topCenter - const Offset(0, 60));
        await tester.pump(kLongPressTimeout);
        await pointer.moveTo(place.centerLeft + const Offset(2, 0));
        expect(await letGo(tester, pointer), isTrue);
      });

      testWidgets('is none when it ends elsewhere', (tester) async {
        await tester.pumpWidget(show(make(focus)));
        final place = tester.getRect(text);
        final pointer = await tester.startGesture(place.center);
        await pointer.moveTo(place.center - const Offset(0, 60));
        expect(await letGo(tester, pointer), isFalse);
      });

      testWidgets('belongs to the first finger of two', (tester) async {
        await tester.pumpWidget(show(make(focus)));
        final Rect(:centerLeft, :center, :centerRight) = tester.getRect(text);
        final first = await tester.startGesture(center, pointer: 1);
        final second = await tester.startGesture(
          centerRight - const Offset(2, 0),
          pointer: 2,
        );
        await second.moveTo(centerLeft + const Offset(2, 0));
        expect(await letGo(tester, second), isFalse);
        await first.moveTo(centerLeft + const Offset(2, 0));
        expect(await letGo(tester, first), isTrue);
      });

      testWidgets('goes to a page that begins to scroll', (tester) async {
        final scroll = ScrollController();
        addTearDown(scroll.dispose);
        await tester.pumpWidget(
          page(
            ListView(
              controller: scroll,
              children: [
                const SizedBox(height: 300),
                make(focus),
                const SizedBox(height: 900),
              ],
            ),
          ),
        );
        final finger = await tester.startGesture(tester.getCenter(text));
        for (var step = 0; step < 5; step++) {
          await finger.moveBy(const Offset(0, -10));
          await tester.pump();
        }
        expect(scroll.offset, greaterThan(20));
        // Back to where the text is now, so that only the page can be what took it.
        await finger.moveTo(tester.getCenter(text));
        expect(await letGo(tester, finger), isFalse);
        await tester.pumpAndSettle();
        await tester.tap(text);
        await tester.pump();
        expect(focus.hasFocus, isTrue);
      });

      for (final (way, off) in <(String, Widget Function())>[
        ('disabled', () => show(make(focus, disabled: true))),
        ('gone', () => show(const SizedBox())),
        ('moved away', () => show(make(focus), top: 300)),
      ]) {
        testWidgets('is lost when it is $way for a moment', (tester) async {
          await tester.pumpWidget(show(make(focus)));
          final place = tester.getCenter(text);
          final pointer = await tester.startGesture(place);
          await tester.pumpWidget(off());
          await tester.pumpWidget(show(make(focus)));
          expect(tester.getCenter(text), place);
          expect(await letGo(tester, pointer), isFalse);
          await tester.tapAt(place);
          await tester.pump();
          expect(focus.hasFocus, isTrue);
        });

        testWidgets('is lost when it is $way as it ends', (tester) async {
          await tester.pumpWidget(show(make(focus)));
          final pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(off());
          await pointer.up();
          await tester.pump();
          expect(focus.hasFocus, isFalse);
        });
      }

      testWidgets('does not count when it began while it was disabled', (
        tester,
      ) async {
        await tester.pumpWidget(show(make(focus, disabled: true)));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(show(make(focus)));
        expect(await letGo(tester, pointer), isFalse);
      });

      testWidgets('goes on through frames that change nothing of it', (
        tester,
      ) async {
        await tester.pumpWidget(show(make(focus)));
        final pointer = await tester.startGesture(tester.getCenter(text));
        for (var frame = 0; frame < 3; frame++) {
          await tester.pumpWidget(show(make(focus)));
        }
        expect(await letGo(tester, pointer), isTrue);
      });
    });
  }

  group('a press that began on', () {
    testWidgets('a Field is lost when another control takes the place', (
      tester,
    ) async {
      Widget at(String key) =>
          show(_leading['the label of a Field']!(focus, key: ValueKey(key)));
      await tester.pumpWidget(at('one'));
      final pointer = await tester.startGesture(tester.getCenter(text));
      await tester.pumpWidget(at('two'));
      expect(await letGo(tester, pointer), isFalse);
      await tester.tap(text);
      await tester.pump();
      expect(focus.hasFocus, isTrue);
    });

    testWidgets('a Field without a key is lost when that gets another label', (
      tester,
    ) async {
      for (final key in [null, const ValueKey('limit')]) {
        Widget at(String label) => show(
          PmField(
            key: key,
            label: label,
            control: PmInput(value: '25', focusNode: focus),
          ),
        );
        await tester.pumpWidget(at('Limit'));
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(at('Limits'));
        // With a key it is the same one, whatever it says.
        expect(await letGo(tester, pointer), key != null);
        await tester.pumpWidget(const SizedBox());
      }
    });

    testWidgets(
      'the label of a control that is disabled for a moment is lost',
      (tester) async {
        for (final isInField in [true, false]) {
          final told = <bool>[];
          Widget at({bool disabled = false}) {
            final control = PmSwitch(
              label: 'Own',
              focusNode: focus,
              disabled: disabled,
              onCheckedChange: told.add,
            );
            return show(
              isInField
                  ? PmField(label: 'Limit', control: control)
                  : Column(
                      children: [
                        PmLabel(text: 'Limit', control: focus),
                        control,
                      ],
                    ),
            );
          }

          await tester.pumpWidget(at());
          final pointer = await tester.startGesture(tester.getCenter(text));
          await tester.pumpWidget(at(disabled: true));
          await tester.pumpWidget(at());
          expect(await letGo(tester, pointer), isFalse);
          expect(told, isEmpty);
          await tester.tap(text);
          await tester.pumpAndSettle();
          expect(told, [true]);
          await tester.pumpWidget(const SizedBox());
        }
      },
    );

    testWidgets('a Label is lost when that names another control', (
      tester,
    ) async {
      final other = FocusNode();
      addTearDown(other.dispose);
      Widget at(FocusNode control) => show(
        Column(
          children: [
            PmLabel(text: 'Limit', control: control),
            PmSwitch(label: 'One', focusNode: focus),
            PmSwitch(label: 'Two', focusNode: other),
          ],
        ),
      );
      await tester.pumpWidget(at(other));
      final pointer = await tester.startGesture(tester.getCenter(text));
      await tester.pumpWidget(at(focus));
      expect(await letGo(tester, pointer), isFalse);
      expect(other.hasFocus, isFalse);
    });

    testWidgets('a group is lost when another Input takes the place', (
      tester,
    ) async {
      Widget at({String label = 'Own', Key? key}) => show(
        PmInputGroup(
          end: 'Limit',
          input: PmInput(key: key, label: label, value: '25', focusNode: focus),
        ),
      );
      const one = ValueKey('one');
      for (final (name, first, then, counts) in [
        ('another key', at(key: one), at(key: const ValueKey('two')), false),
        ('another label', at(), at(label: 'Other'), false),
        (
          'another label of the same key',
          at(key: one),
          at(key: one, label: 'Other'),
          true,
        ),
      ]) {
        await tester.pumpWidget(first);
        final pointer = await tester.startGesture(tester.getCenter(text));
        await tester.pumpWidget(then);
        expect(await letGo(tester, pointer), counts, reason: name);
        await tester.pumpWidget(const SizedBox());
      }
    });
  });

  group('all that is no Button and no Input in a group is one piece:', () {
    for (final direction in TextDirection.values) {
      testWidgets('a press goes from any of it to any other, '
          '${direction.name}', (tester) async {
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: PmInput(label: 'Own', value: '25', focusNode: focus),
              start: 'USD',
              // It has no room for all of its letters.
              end: 'per day and per night',
              endIcon: _icon,
              startButtons: const [
                PmButton(label: 'Go', size: PmButtonSize.sm),
              ],
            ),
            direction: direction,
          ),
        );
        final frame = tester.getRect(find.byType(PmInputGroup));
        final go = tester.getRect(find.byType(PmButton));
        final first = tester.getRect(find.text('USD'));
        final isMirrored = direction == TextDirection.rtl;
        final cut = tester.getRect(find.text('per day and per night'));
        final pieces = {
          'the first text': first.center,
          'the gap behind it': isMirrored
              ? first.centerLeft - const Offset(4, 0)
              : first.centerRight + const Offset(4, 0),
          'the cut text': cut.center,
          'the icon': tester.getCenter(find.byKey(const ValueKey('icon'))),
          'the padding': isMirrored
              ? frame.centerLeft + const Offset(6, 0)
              : frame.centerRight - const Offset(6, 0),
          'the edge above': Offset(cut.center.dx, frame.top + 2),
        };
        final ends = {
          for (final MapEntry(:key, :value) in pieces.entries)
            key: (value, true),
          'the Input': (tester.getCenter(find.byType(EditableText)), true),
          'a Button': (go.center, false),
          'the page': (frame.topCenter - const Offset(0, 3), false),
        };
        for (final MapEntry(key: from, value: start) in pieces.entries) {
          for (final MapEntry(key: to, value: (end, counts)) in ends.entries) {
            if (from == to) continue;
            final pointer = await tester.startGesture(start);
            await pointer.moveTo(end);
            expect(
              await letGo(tester, pointer),
              counts,
              reason: 'from $from to $to',
            );
          }
        }
        // A way over a Button is none to it.
        final pointer = await tester.startGesture(first.center);
        await pointer.moveTo(go.center);
        await tester.pump();
        await pointer.moveTo(first.center);
        expect(await letGo(tester, pointer), isTrue);
      });
    }

    testWidgets('a mouse that goes over it into the Input selects nothing', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(_leading['a text of an Input Group']!(focus)),
      );
      final pointer = await tester.startGesture(
        tester.getCenter(text),
        kind: PointerDeviceKind.mouse,
      );
      await pointer.moveTo(tester.letterAt(0));
      await pointer.up();
      await tester.pump();
      expect(focus.hasFocus, isTrue);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 2));
    });
  });
}
