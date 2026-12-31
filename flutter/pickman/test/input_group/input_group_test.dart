// What the cases of design/components/input-group.json cannot say.

import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart';

final inputGroup = find.byType(PmInputGroup);
final input = find.byType(PmInput);
final caret = find.byType(EditableText);

Finder button(String label) =>
    find.byWidgetPredicate((one) => one is PmButton && one.label == label);

const icon = BoxIcon(key: ValueKey('icon'));
final iconFound = find.byKey(const ValueKey('icon'));

const limit = PmInput(label: 'Daily limit', value: '25');
const wrong = PmInput(label: 'Daily limit', value: '25', invalid: true);
const shut = PmInput(label: 'Daily limit', value: '25', disabled: true);

PmButton small(String label, {VoidCallback? onPress, bool disabled = false}) =>
    PmButton(
      label: label,
      size: PmButtonSize.sm,
      variant: PmButtonVariant.secondary,
      onPress: onPress,
      disabled: disabled,
    );

Widget show(
  Widget child, {
  double width = 400,
  bool reduced = false,
  TextDirection direction = TextDirection.ltr,
}) => page(
  // A screen reader learns the direction in this way from the language of an application.
  Semantics(
    container: true,
    textDirection: direction,
    child: SizedBox(width: width, child: child),
  ),
  reduced: reduced,
  direction: direction,
);

bool hasFocus(WidgetTester tester) =>
    tester.widget<EditableText>(caret).focusNode.hasFocus;

/// An Input that changes by itself, without the group around it.
class OwnInput extends StatefulWidget {
  const OwnInput({super.key});

  @override
  State<OwnInput> createState() => OwnInputState();
}

class OwnInputState extends State<OwnInput> {
  var _isDisabled = false;

  void disable({required bool on}) => setState(() => _isDisabled = on);

  @override
  Widget build(BuildContext context) =>
      PmInput(label: 'Daily limit', value: '25', disabled: _isDisabled);
}

void main() {
  group('its frame', () {
    testWidgets('shows the focus of the Input, and not that of a Button', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            start: r'$',
            startButtons: [small('Before')],
            endButtons: [small('Behind')],
          ),
        ),
      );
      ({Color color, double width}) line() {
        final first = drawnBy(inputGroup).first;
        return (color: first.color, width: first.width ?? 0);
      }

      expect(line(), (color: light.border, width: 1.0));
      expect(tester.getSize(inputGroup), const Size(400, 48));

      await tester.tap(input);
      await tester.pumpAndSettle();
      expect(hasFocus(tester), isTrue);
      expect(line(), (color: light.ring, width: 2.0));

      await tab(tester);
      await tester.pumpAndSettle();
      expect(hasFocus(tester), isFalse);
      expect(line(), (color: light.border, width: 1.0));
      expect(ringOf(button('Behind')), isNotNull);
      expect(ringOf(button('Before')), isNull);
    });

    testWidgets('shows the mouse wherever it is inside, over a Button too', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            start: r'$',
            endIcon: icon,
            endButtons: [small('Reset')],
          ),
        ),
      );
      final frame = tester.getRect(inputGroup);
      final rest = fillOf(button('Reset'));
      final mouse = await hoverOver(tester, Offset.zero);
      Future<Color> at(Offset point) async {
        await mouse.moveTo(point);
        await tester.pump();
        await tester.pumpAndSettle();
        return drawnBy(inputGroup).first.color;
      }

      expect(await at(Offset.zero), light.border);
      for (final point in [
        tester.getCenter(find.text(r'$')),
        tester.getCenter(iconFound),
        tester.getCenter(caret),
        frame.centerLeft + const Offset(8, 0),
        tester.getCenter(button('Reset')),
      ]) {
        expect(await at(point), light.borderStrong, reason: '$point');
      }
      // The Button shows the mouse as well.
      expect(fillOf(button('Reset')), isNot(rest));
    });

    testWidgets('has the error alone, and moves with all that is in it, once', (
      tester,
    ) async {
      Widget at(PmInput input) => show(
        PmInputGroup(input: input, end: 'USD', endButtons: [small('Reset')]),
      );
      await tester.pumpWidget(at(limit));
      final parts = [caret, find.text('USD'), button('Reset')];
      double x(Finder part) => tester.getTopLeft(part).dx;
      final starts = [for (final part in parts) x(part)];
      await tester.pumpWidget(at(wrong));
      for (final (index, place) in [0, -6, 6, -4, 4, -2, 0].indexed) {
        if (index > 0) await tester.pump(const Duration(milliseconds: 75));
        for (final (index, part) in parts.indexed) {
          expect(x(part) - starts[index], closeTo(place, 0.01));
        }
      }
      await tester.pumpAndSettle();
      expect(drawnBy(inputGroup).take(2).map((one) => one.color), [
        light.destructiveOutline,
        light.destructiveTintHover,
      ]);
      expect(drawnBy(input), isEmpty);
      // Another text beside it moves nothing.
      final now = x(caret);
      await tester.pumpWidget(
        show(
          PmInputGroup(input: wrong, end: 'EUR', endButtons: [small('Reset')]),
        ),
      );
      await tester.pump(const Duration(milliseconds: 75));
      expect(x(caret), now);
    });

    testWidgets('moves when full motion is back together with the error', (
      tester,
    ) async {
      Widget at(PmInput input, {required bool reduced}) => show(
        PmInputGroup(input: input, start: r'$'),
        reduced: reduced,
      );
      await tester.pumpWidget(at(limit, reduced: true));
      final x = tester.getTopLeft(caret).dx;
      await tester.pumpWidget(at(wrong, reduced: false));
      await tester.pump(const Duration(milliseconds: 75));
      expect(tester.getTopLeft(caret).dx - x, closeTo(-6, 0.01));
    });

    testWidgets('stands still at an error with reduced motion', (tester) async {
      Widget at(PmInput input) =>
          show(PmInputGroup(input: input, start: r'$'), reduced: true);
      await tester.pumpWidget(at(limit));
      final x = tester.getTopLeft(caret).dx;
      await tester.pumpWidget(at(wrong));
      for (var moment = 0; moment < 30; moment++) {
        expect(tester.getTopLeft(caret).dx, x);
        await tester.pump(ms16);
      }
      expect(drawnBy(inputGroup).first.color, light.destructiveOutline);
    });
  });

  group('the room', () {
    for (final direction in TextDirection.values) {
      final isMirrored = direction == TextDirection.rtl;

      /// How far a part begins and ends from the start of the group.
      (double, double) span(WidgetTester tester, Finder part) {
        final frame = tester.getRect(inputGroup);
        final place = tester.getRect(part);
        return isMirrored
            ? (frame.right - place.right, frame.right - place.left)
            : (place.left - frame.left, place.right - frame.left);
      }

      testWidgets(
        'of texts and icons is 16 with gaps of 8, ${direction.name}',
        (tester) async {
          await tester.pumpWidget(
            show(
              const PmInputGroup(
                input: limit,
                startIcon: BoxIcon(key: ValueKey('first')),
                start: r'$',
                end: 'per day',
                endIcon: icon,
              ),
              direction: direction,
            ),
          );
          final start = span(tester, find.text(r'$'));
          final end = span(tester, find.text('per day'));
          expect(span(tester, find.byKey(const ValueKey('first'))), (16, 32));
          expect(start, (40, 40 + letter));
          expect(end, (400 - 40 - 7 * letter, 400 - 40));
          expect(span(tester, iconFound), (400 - 32, 400 - 16));
          expect(span(tester, input), (start.$2 + 8, end.$1 - 8));
          // All in the middle of the frame.
          final middle = tester.getCenter(inputGroup).dy;
          for (final part in [
            find.text(r'$'),
            find.text('per day'),
            iconFound,
            caret,
          ]) {
            expect(tester.getCenter(part).dy, middle);
          }
        },
      );

      testWidgets('of Buttons is 4 with gaps of 4, ${direction.name}', (
        tester,
      ) async {
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: limit,
              startButtons: [small('A'), small('B')],
              startIcon: const BoxIcon(key: ValueKey('first')),
              start: r'$',
              end: '%',
              endIcon: icon,
              endButtons: [small('C'), small('D')],
            ),
            width: 700,
            direction: direction,
          ),
        );
        final places = [
          for (final part in [
            button('A'),
            button('B'),
            find.byKey(const ValueKey('first')),
            find.text(r'$'),
            input,
            find.text('%'),
            iconFound,
            button('C'),
            button('D'),
          ])
            span(tester, part),
        ];
        expect(places.first.$1, 4);
        expect(places.last.$2, 700 - 4);
        expect(
          [
            for (var at = 1; at < places.length; at++)
              places[at].$1 - places[at - 1].$2,
          ],
          [4, 4, 4, 8, 8, 4, 4, 4],
        );
      });
    }

    testWidgets('is 208 where the parent sets no limit', (tester) async {
      await tester.pumpWidget(
        page(
          const Row(
            mainAxisSize: MainAxisSize.min,
            children: [PmInputGroup(input: limit, start: r'$')],
          ),
        ),
      );
      expect(tester.getSize(inputGroup), const Size(208, 48));
    });

    testWidgets('leaves the texts at most a half, the first one first', (
      tester,
    ) async {
      Future<(double, double, double)> widths(
        String start,
        String end, {
        double width = 400,
      }) async {
        await tester.pumpWidget(
          show(
            PmInputGroup(input: limit, start: start, end: end),
            width: width,
          ),
        );
        return (
          tester.getSize(find.text(start)).width,
          tester.getSize(input).width,
          tester.getSize(find.text(end)).width,
        );
      }

      // Two paddings of 16 and two gaps of 8 leave 352, of which 176 are for the texts.
      expect(await widths('A' * 5, 'B' * 5), (70.0, 212.0, 70.0));
      expect(await widths('A' * 5, 'B' * 20), (70.0, 176.0, 106.0));
      expect(await widths('A' * 20, 'B' * 5), (176.0, 176.0, 0.0));
      // 80 for the texts.
      expect(await widths('A', 'B' * 20, width: 208), (14.0, 80.0, 66.0));
      expect(tester.takeException(), isNull);
    });

    testWidgets('of a text that is cut keeps all of it for a screen reader', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      const end = 'per day, for this project only';
      await tester.pumpWidget(
        show(
          const PmInputGroup(input: limit, start: r'$', end: end),
          width: 208,
        ),
      );
      final text = tester.widget<RichText>(
        find.descendant(of: find.text(end), matching: find.byType(RichText)),
      );
      expect((text.maxLines, text.overflow), (1, TextOverflow.ellipsis));
      expect(announcedAs(tester, 'Daily limit').hint, r'$ ' + end);
      expect(allAnnouncedAs(tester, end), isEmpty);
      semantics.dispose();
    });

    // A letter is as wide as the text is high: 14 in the texts and 12 in a Button, whose paddings take 24, and
    // an icon in it 14 with a gap of 6. The room is the frame without its paddings, gaps and icons. The Buttons
    // have at most two thirds of it, the texts at most half of what these leave, and the Input the rest.
    PmButton withIcon(String label) =>
        PmButton(label: label, icon: icon, size: PmButtonSize.sm);
    const eye = PmButton(label: 'Eye', icon: icon, size: PmButtonSize.iconSm);
    const long = 'Apply this setting to all workspaces';
    PmInputGroup withText(List<Widget> all) => PmInputGroup(
      input: limit,
      end: 'per day',
      endIcon: icon,
      endButtons: all,
    );
    PmInputGroup withAll(List<Widget> all) => PmInputGroup(
      input: limit,
      startIcon: icon,
      start: 'USD',
      end: 'day',
      endIcon: icon,
      endButtons: all,
    );
    for (final (name, scale, width, group, buttons, texts, own)
        in <
          (
            String,
            double,
            double,
            PmInputGroup Function(List<Widget> buttons),
            List<(PmButton, double)>,
            Map<String, double>,
            double,
          )
        >[
          (
            'all that they need, where that is less',
            1,
            700,
            withText,
            [(small('Go'), 48), (small('Replace the key'), 204)],
            {'per day': 98},
            644 - 252 - 98,
          ),
          (
            'two thirds, of which the widest one gives way',
            2,
            320,
            withText,
            [(small('Go'), 72), (small('Replace the key'), 248 * 2 / 3 - 72)],
            {'per day': 248 / 6},
            248 / 6,
          ),
          (
            'two thirds, of which both give way',
            2,
            240,
            withText,
            [(small('Go'), 56), (small('Replace the key'), 56)],
            {'per day': 28},
            28,
          ),
          (
            'two thirds, also a single one',
            1,
            320,
            (all) => PmInputGroup(input: limit, endButtons: all),
            [(small(long), 292 * 2 / 3)],
            {},
            292 / 3,
          ),
          (
            'two thirds, and one that shows only an icon keeps its size',
            2,
            208,
            (all) => PmInputGroup(input: limit, startButtons: all),
            [(eye, 40), (small('Replace the key'), 176 * 2 / 3 - 40)],
            {},
            176 / 3,
          ),
          (
            'two thirds, with icons that keep their size',
            2,
            390,
            withAll,
            [(withIcon('Reset'), 90), (withIcon('Apply'), 90)],
            {'USD': 45, 'day': 0},
            45,
          ),
          (
            'more than two thirds for paddings, icons and ellipses',
            2,
            320,
            withAll,
            [(withIcon('Reset'), 82), (withIcon('Apply'), 82)],
            {'USD': 18, 'day': 0},
            18,
          ),
          (
            'their least width with a narrow Input beside them',
            2,
            308,
            withAll,
            [(withIcon('Reset'), 82), (withIcon('Apply'), 82)],
            {'USD': 12, 'day': 0},
            12,
          ),
        ]) {
      for (final direction in TextDirection.values) {
        testWidgets('has for the Buttons $name, ${direction.name}', (
          tester,
        ) async {
          final semantics = tester.ensureSemantics();
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          await tester.pumpWidget(
            show(
              group([for (final (button, _) in buttons) button]),
              width: width,
              direction: direction,
            ),
          );
          expect(tester.takeException(), isNull);
          double widthOf(Finder part) => tester.getSize(part).width;
          for (final (one, room) in buttons) {
            expect(
              widthOf(button(one.label)),
              closeTo(room, 0.01),
              reason: one.label,
            );
          }
          for (final MapEntry(key: text, value: room) in texts.entries) {
            expect(widthOf(find.text(text)), closeTo(room, 0.01), reason: text);
          }
          expect(widthOf(input), closeTo(own, 0.01));
          expect(widthOf(caret), greaterThan(0));
          // It can be found by a screen reader, and pressed.
          expect(
            tester.semantics.simulatedAccessibilityTraversal().map(
              (node) => node.label,
            ),
            contains('Daily limit'),
          );
          await tester.tap(input);
          await tester.pump();
          expect(hasFocus(tester), isTrue);
          semantics.dispose();
        });
      }
    }

    testWidgets('keeps the ellipsis of each Button even where the row is cut', (
      tester,
    ) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      for (final direction in TextDirection.values) {
        for (final width in [260.0, 60.0]) {
          await tester.pumpWidget(
            show(
              withAll([withIcon('Reset'), withIcon('Apply')]),
              width: width,
              direction: direction,
            ),
          );
          // 24 padding, 28 icon, 6 gap and 24 ellipsis.
          for (final label in ['Reset', 'Apply']) {
            expect(tester.getSize(button(label)).width, 82);
            expect(tester.getSize(find.text(label)).width, 24);
          }
          // As wide as its caret, so that it can be found.
          expect(tester.getSize(input).width, 1);
          expect(tester.getSize(find.text('USD')).width, 0);
          expect(tester.getSize(find.text('day')).width, 0);
          expect(tester.takeException(), isNull);
        }
      }
    });

    testWidgets('draws an ellipsis for both a Button and a text beside it', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      for (final direction in TextDirection.values) {
        for (final width in [240.0, 320.0]) {
          await tester.pumpWidget(
            show(
              withText([small('Go'), small('Replace the key')]),
              width: width,
              direction: direction,
            ),
          );
          final shown = await shownBy(tester);
          expect(
            shown.at(tester.getCenter(find.text('per day'))),
            light.mutedForeground,
          );
          if (width == 240) {
            for (final label in ['Go', 'Replace the key']) {
              expect(
                shown.at(tester.getCenter(find.text(label))),
                light.foreground,
              );
              expect(allAnnouncedAs(tester, label), hasLength(1));
            }
          }
          expect(announcedAs(tester, 'Daily limit').hint, 'per day');
        }
      }
      semantics.dispose();
    });

    testWidgets('holds all of it at any width and text size', (tester) async {
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      for (final scale in [1.0, 2.0, 3.0]) {
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        for (var width = 20.0; width < 500; width += 13) {
          for (final (atStart, atEnd) in [
            (null, [withIcon('Reset'), small('Apply')]),
            ([eye, small(long)], [small('Go')]),
          ]) {
            await tester.pumpWidget(
              show(
                PmInputGroup(
                  input: limit,
                  start: 'USD',
                  startIcon: icon,
                  startButtons: atStart,
                  end: 'per day',
                  endButtons: atEnd,
                ),
                width: width,
              ),
            );
            final reason = '$width at $scale';
            expect(tester.takeException(), isNull, reason: reason);
            expect(tester.getSize(inputGroup).width, width);
          }
        }
      }
    });

    testWidgets('draws nothing outside its frame where nothing fits', (
      tester,
    ) async {
      final told = <String>[];
      for (final direction in TextDirection.values) {
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: limit,
              endButtons: [
                for (final name in ['One', 'Two', 'Three'])
                  PmButton(
                    label: name,
                    icon: icon,
                    size: PmButtonSize.sm,
                    onPress: () => told.add(name),
                  ),
              ],
            ),
            width: 50,
            direction: direction,
          ),
        );
        final frame = tester.getRect(inputGroup);
        final last = tester.getRect(button('Three'));
        expect(frame.overlaps(last), isFalse);
        final shown = await shownBy(tester);
        expect(shown.within(last), {light.background});
        // Nor in the corners, which the frame rounds off.
        final isMirrored = direction == TextDirection.rtl;
        for (final corner in [
          isMirrored ? frame.topLeft : frame.topRight,
          isMirrored ? frame.bottomLeft : frame.bottomRight,
        ]) {
          final inwards = (frame.center - corner) / 5;
          expect(shown.at(corner + inwards), light.background);
        }
        await tester.tapAt(last.center);
        expect(told, isEmpty);
      }
    });

    testWidgets('has as much as its Buttons need where it may choose', (
      tester,
    ) async {
      await tester.pumpWidget(
        page(
          IntrinsicWidth(
            child: PmInputGroup(
              input: const PmInput(label: 'One', value: '1'),
              endButtons: [small('Replace the key')],
            ),
          ),
        ),
      );
      expect(
        tester.getSize(button('Replace the key')).width,
        closeTo(204, 0.01),
      );
      expect(tester.getSize(input).width, greaterThanOrEqualTo(101.9));
    });

    testWidgets('may be asked for before it is laid out', (tester) async {
      await tester.pumpWidget(
        page(
          IntrinsicWidth(
            child: IntrinsicHeight(
              child: PmInputGroup(
                input: limit,
                start: r'$',
                endIcon: icon,
                endButtons: [small('Reset')],
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(tester.getSize(inputGroup).height, 48);
    });

    testWidgets('grows with the text of the user', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 3;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpWidget(
        show(const PmInputGroup(input: limit, start: r'$', endIcon: icon)),
      );
      expect(tester.getSize(inputGroup).height, 3 * line);
      expect(tester.getSize(find.text(r'$')), const Size(3 * letter, 3 * line));
      // The icon is drawn larger, and leaves 16 behind it.
      final drawn = MatrixUtils.transformRect(
        tester.renderObject<RenderBox>(iconFound).getTransformTo(null),
        Offset.zero & tester.getSize(iconFound),
      );
      expect(drawn.width, greaterThan(16 * 2));
      expect(drawn.right, tester.getRect(inputGroup).right - 16);
      expect(tester.takeException(), isNull);
    });
  });

  group('a press beside the text', () {
    testWidgets('gives the Input the focus, on a text, an icon and free room', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            start: r'$',
            end: 'per day',
            endIcon: icon,
            startButtons: [small('Before')],
          ),
        ),
      );
      final frame = tester.getRect(inputGroup);
      final start = tester.getRect(find.text(r'$'));
      for (final (name, point) in [
        ('the start', start.center),
        ('the end', tester.getCenter(find.text('per day'))),
        ('the icon', tester.getCenter(iconFound)),
        ('the padding', frame.centerRight - const Offset(8, 0)),
        ('above a text', Offset(start.center.dx, frame.top + 2)),
        ('a gap', start.centerRight + const Offset(4, 0)),
      ]) {
        await tester.tapAt(point);
        await tester.pump();
        expect(hasFocus(tester), isTrue, reason: name);
        expect(tester.testTextInput.isVisible, isTrue, reason: name);
        expect(
          tester.shown.selection,
          const TextSelection.collapsed(offset: 2),
        );
        FocusManager.instance.primaryFocus!.unfocus();
        await tester.pump();
        expect(hasFocus(tester), isFalse);
      }
    }, variant: TargetPlatformVariant.all());

    testWidgets('leaves the caret where it was, and nothing selected', (
      tester,
    ) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      final told = <bool>[];
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: PmInput(label: 'Limit', value: '2500', focusNode: focus),
            end: 'per day',
          ),
        ),
      );
      await tester.tapAt(tester.letterAt(1));
      await tester.pump(kDoubleTapTimeout);
      expect(tester.shown.selection.extentOffset, 1);
      focus.addListener(() => told.add(focus.hasFocus));
      for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
        await tester.tapAt(tester.getCenter(find.text('per day')), kind: kind);
        await tester.pump(kDoubleTapTimeout);
        expect(
          tester.shown.selection,
          const TextSelection.collapsed(offset: 1),
        );
      }
      tester.editable.userUpdateTextEditingValue(
        tester.shown.copyWith(
          selection: const TextSelection(baseOffset: 0, extentOffset: 3),
        ),
        SelectionChangedCause.keyboard,
      );
      await tester.tapAt(
        tester.getCenter(find.text('per day')),
        kind: PointerDeviceKind.mouse,
      );
      await tester.pump(kDoubleTapTimeout);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 3));
      // It had the focus all the time.
      expect(told, isEmpty);
    }, variant: TargetPlatformVariant.all());

    testWidgets('works on a read-only Input, and not on a disabled one', (
      tester,
    ) async {
      Widget at({bool readOnly = false, bool disabled = false}) => show(
        PmInputGroup(
          input: PmInput(
            label: 'API key',
            value: 'hk',
            readOnly: readOnly,
            disabled: disabled,
          ),
          end: 'per day',
        ),
      );
      await tester.pumpWidget(at(disabled: true));
      await tester.tapAt(tester.getCenter(find.text('per day')));
      await tester.pump();
      expect(hasFocus(tester), isFalse);
      await tester.pumpWidget(at(readOnly: true));
      await tester.tapAt(tester.getCenter(find.text('per day')));
      await tester.pump();
      expect(hasFocus(tester), isTrue);
    });

    for (final direction in TextDirection.values) {
      testWidgets(
        'counts where it ends beside the text too, ${direction.name}',
        (tester) async {
          await tester.pumpWidget(
            show(
              PmInputGroup(
                input: limit,
                startIcon: icon,
                end: 'per day',
                endButtons: [small('Reset')],
              ),
              direction: direction,
            ),
          );
          final frame = tester.getRect(inputGroup);
          final text = tester.getRect(find.text('per day'));
          final reset = tester.getRect(button('Reset'));
          final first = tester.getRect(iconFound);
          final letters = tester.getRect(caret);
          final isMirrored = direction == TextDirection.rtl;
          final edge = isMirrored ? frame.centerRight : frame.centerLeft;
          final out = isMirrored ? const Offset(1, 0) : const Offset(-1, 0);
          for (final (name, from, to, counts) in [
            ('out of the padding', edge - out * 2, edge + out * 3, false),
            (
              'up from above a text',
              Offset(text.center.dx, frame.top + 2),
              Offset(text.center.dx, frame.top - 3),
              false,
            ),
            (
              'down out of an icon',
              Offset(tester.getCenter(iconFound).dx, frame.bottom - 2),
              Offset(tester.getCenter(iconFound).dx, frame.bottom + 3),
              false,
            ),
            (
              'from a text to a Button',
              (isMirrored ? text.centerLeft : text.centerRight) + out * 2,
              (isMirrored ? reset.centerRight : reset.centerLeft) - out * 2,
              false,
            ),
            (
              'from an icon to the letters of the Input',
              (isMirrored ? first.centerLeft : first.centerRight) + out * 2,
              (isMirrored ? letters.centerRight : letters.centerLeft) - out * 4,
              true,
            ),
            (
              'from a text to the free room',
              text.center,
              Offset(text.center.dx, frame.top + 10),
              true,
            ),
          ]) {
            final finger = await tester.startGesture(from);
            await finger.moveTo(to);
            await finger.up();
            await tester.pump();
            expect(hasFocus(tester), counts, reason: name);
            FocusManager.instance.primaryFocus!.unfocus();
            await tester.pump();
          }
        },
      );
    }

    testWidgets('does nothing when the group goes away from under it', (
      tester,
    ) async {
      Widget at(double x) => page(
        Align(
          alignment: Alignment.topLeft,
          child: Padding(
            padding: EdgeInsets.only(left: x),
            child: const SizedBox(
              width: 300,
              child: PmInputGroup(input: limit, start: r'$'),
            ),
          ),
        ),
      );
      await tester.pumpWidget(at(0));
      final finger = await tester.startGesture(
        tester.getCenter(find.text(r'$')),
      );
      await tester.pumpWidget(at(200));
      await finger.up();
      await tester.pump();
      expect(hasFocus(tester), isFalse);
    });

    testWidgets('gives the focus to its own Input of two', (tester) async {
      await tester.pumpWidget(
        show(
          const Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              PmInputGroup(
                input: PmInput(label: 'One', value: '1'),
                end: 'a',
              ),
              PmInputGroup(
                input: PmInput(label: 'Two', value: '2'),
                end: 'b',
              ),
            ],
          ),
        ),
      );
      List<bool> focus() => [
        for (final one in tester.widgetList<EditableText>(caret))
          one.focusNode.hasFocus,
      ];
      await tester.tapAt(tester.getCenter(find.text('b')));
      await tester.pump();
      expect(focus(), [false, true]);
      await tester.tapAt(tester.getCenter(find.text('a')));
      await tester.pump();
      expect(focus(), [true, false]);
    });
  });

  group('a disabled Input', () {
    testWidgets('dims the frame once with all in it, and stops its Buttons', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final told = <String>[];
      Widget at(PmInput input) => show(
        PmInputGroup(
          input: input,
          start: r'$',
          startButtons: [small('Before', onPress: () => told.add('Before'))],
          endButtons: [
            small('Behind', onPress: () => told.add('Behind')),
            small('Off', disabled: true),
          ],
        ),
      );
      await tester.pumpWidget(at(shut));
      await tester.pumpAndSettle();
      expect(dimsOf(tester, inputGroup), [PmOpacity.base.disabled]);
      for (final label in ['Before', 'Behind']) {
        await tester.tap(button(label), warnIfMissed: false);
        await tab(tester);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await tester.sendKeyEvent(LogicalKeyboardKey.space);
        await tester.pump();
        final data = announcedAs(tester, label);
        expect(data.flagsCollection.isEnabled.toBoolOrNull(), isFalse);
        expect(data.hasAction(SemanticsAction.tap), isFalse);
      }
      expect(told, isEmpty);
      expect(focusedLabel(tester), isNull);

      // As soon as the Input is there again, they are too. The one that is disabled itself dims itself.
      await tester.pumpWidget(at(limit));
      expect(dimsOf(tester, button('Before')), isEmpty);
      expect(dimsOf(tester, button('Off')), [PmOpacity.base.disabled]);
      await tester.tap(button('Before'));
      await tester.tap(button('Behind'));
      await tester.pump();
      expect(told, ['Before', 'Behind']);
      semantics.dispose();
    });

    for (final (name, wrap) in <(String, Widget Function(Widget))>[
      ('alone', (child) => child),
      (
        'which is built last',
        (child) => LayoutBuilder(builder: (_, _) => child),
      ),
    ]) {
      testWidgets('stops them in the first frame, $name', (tester) async {
        final semantics = tester.ensureSemantics();
        final told = <String>[];
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: wrap(shut),
              startButtons: [
                small('Before', onPress: () => told.add('Before')),
              ],
              endButtons: [small('Behind', onPress: () => told.add('Behind'))],
            ),
          ),
        );
        for (final label in ['Before', 'Behind']) {
          await tester.tap(button(label), warnIfMissed: false);
          final data = announcedAs(tester, label);
          expect(data.hasAction(SemanticsAction.tap), isFalse, reason: label);
          expect(data.flagsCollection.isEnabled.toBoolOrNull(), isFalse);
        }
        expect(told, isEmpty);
        await tab(tester);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await tester.pumpAndSettle();
        expect(told, isEmpty);
        expect(focusedLabel(tester), isNull);
        semantics.dispose();
      });
    }

    testWidgets('stops them in the frame in which it becomes one', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final told = <String>[];
      final own = GlobalKey<OwnInputState>();
      Widget at(Widget input) => show(
        PmInputGroup(
          input: input,
          startButtons: [small('Before', onPress: () => told.add('Before'))],
          endButtons: [small('Behind', onPress: () => told.add('Behind'))],
        ),
      );
      Future<void> tryBoth({required bool works}) async {
        for (final label in ['Before', 'Behind']) {
          final data = announcedAs(tester, label);
          expect(data.hasAction(SemanticsAction.tap), works, reason: label);
          expect(
            data.flagsCollection.isEnabled.toBoolOrNull(),
            works,
            reason: label,
          );
          await tester.tap(button(label), warnIfMissed: false);
        }
        expect(told, works ? ['Before', 'Behind'] : isEmpty);
        told.clear();
      }

      // The application gives another Input.
      await tester.pumpWidget(at(limit));
      await tryBoth(works: true);
      await tester.pumpWidget(at(shut));
      await tryBoth(works: false);

      // The Input changes by itself, and the group is not built again with it.
      await tester.pumpWidget(at(OwnInput(key: own)));
      await tester.pumpAndSettle();
      await tryBoth(works: true);
      own.currentState!.disable(on: true);
      await tester.pump();
      await tryBoth(works: false);
      await tester.pumpAndSettle();
      await tryBoth(works: false);
      own.currentState!.disable(on: false);
      await tester.pumpAndSettle();
      await tryBoth(works: true);
      semantics.dispose();
    });

    testWidgets('is one in a disabled Field too, which dims it', (
      tester,
    ) async {
      final told = <String>[];
      Widget at({required bool disabled, PmInput input = limit}) => page(
        FieldScope(
          label: 'Daily limit',
          disabled: disabled,
          child: SizedBox(
            width: 400,
            child: PmInputGroup(
              input: input,
              startButtons: [
                small('Before', onPress: () => told.add('Before')),
              ],
              endButtons: [small('Behind', onPress: () => told.add('Behind'))],
            ),
          ),
        ),
      );
      for (final input in [limit, shut]) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(at(disabled: true, input: input));
        await tester.tap(button('Before'), warnIfMissed: false);
        await tester.tap(button('Behind'), warnIfMissed: false);
        expect(told, isEmpty);
        expect(dimsOf(tester, inputGroup), isEmpty);
      }
      await tester.pumpWidget(at(disabled: false));
      await tester.tap(button('Before'));
      expect(told, ['Before']);
      // A finger that is down when the Field shuts presses nothing.
      told.clear();
      final finger = await tester.startGesture(
        tester.getCenter(button('Behind')),
      );
      await tester.pumpWidget(at(disabled: true));
      await finger.up();
      await tester.pump();
      expect(told, isEmpty);
    });

    testWidgets('takes the focus from a Button of the group', (tester) async {
      final semantics = tester.ensureSemantics();
      Widget at(PmInput input) =>
          show(PmInputGroup(input: input, endButtons: [small('Reset')]));
      await tester.pumpWidget(at(limit));
      await tab(tester);
      await tab(tester);
      expect(focusedLabel(tester), 'Reset');
      await tester.pumpWidget(at(shut));
      await tester.pump();
      expect(focusedLabel(tester), isNull);
      semantics.dispose();
    });

    // The Input changes by itself or while it is laid out, so its Buttons are not built again with it.
    for (final (name, wrap) in <(String, Widget Function(Widget))>[
      ('that changes by itself', (child) => child),
      (
        'that is built last',
        (child) => LayoutBuilder(builder: (_, _) => child),
      ),
    ]) {
      for (final side in ['start', 'end']) {
        /// Shows the group, and gives what shuts its Input and what tells a press of the Button.
        Future<(FocusNode, List<String>, void Function({required bool on}))>
        open(WidgetTester tester) async {
          final node = FocusNode();
          addTearDown(node.dispose);
          final told = <String>[];
          final own = GlobalKey<OwnInputState>();
          final buttons = [
            PmButton(
              label: 'Reset',
              size: PmButtonSize.sm,
              focusNode: node,
              onPress: () => told.add('Reset'),
            ),
          ];
          await tester.pumpWidget(
            show(
              PmInputGroup(
                input: wrap(OwnInput(key: own)),
                startButtons: side == 'start' ? buttons : null,
                endButtons: side == 'end' ? buttons : null,
              ),
            ),
          );
          return (node, told, own.currentState!.disable);
        }

        testWidgets(
          '$name takes the keys from a Button at the $side in the first '
          'frame',
          (tester) async {
            for (final key in [
              LogicalKeyboardKey.enter,
              LogicalKeyboardKey.space,
            ]) {
              await tester.pumpWidget(const SizedBox.shrink());
              final (node, told, disable) = await open(tester);
              node.requestFocus();
              await tester.pumpAndSettle();
              disable(on: true);
              await tester.pump();
              await tester.sendKeyEvent(key);
              expect(told, isEmpty, reason: key.debugName);
              expect(node.hasFocus, isFalse);
            }
          },
        );

        testWidgets('$name takes the press from a Button at the $side that is '
            'held', (tester) async {
          final (node, told, disable) = await open(tester);
          final reset = tester.getCenter(button('Reset'));
          var finger = await tester.startGesture(reset);
          await tester.pump(ms80);
          disable(on: true);
          await tester.pump();
          await finger.up();
          await tester.pump();
          expect(told, isEmpty);
          expect(node.hasFocus, isFalse);

          // Nor when the Input is back before the finger lets go.
          disable(on: false);
          await tester.pumpAndSettle();
          finger = await tester.startGesture(reset);
          disable(on: true);
          await tester.pump();
          disable(on: false);
          await tester.pump();
          await finger.up();
          expect(told, isEmpty);
          // The next press counts.
          await tester.pumpAndSettle();
          await tester.tapAt(reset);
          expect(told, ['Reset']);
        });

        testWidgets('$name leaves no focus to a Button at the $side', (
          tester,
        ) async {
          final (node, _, disable) = await open(tester);
          disable(on: true);
          await tester.pump();
          node.requestFocus();
          // Without another frame, in which the Button would know it.
          await tester.idle();
          expect(node.hasFocus, isFalse);
          disable(on: false);
          await tester.pumpAndSettle();
          node.requestFocus();
          await tester.pump();
          expect(node.hasFocus, isTrue);
        });
      }
    }

    testWidgets('takes no press that began on a text of the group', (
      tester,
    ) async {
      final own = GlobalKey<OwnInputState>();
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: OwnInput(key: own),
            end: 'per day',
          ),
        ),
      );
      final finger = await tester.startGesture(
        tester.getCenter(find.text('per day')),
      );
      own.currentState!.disable(on: true);
      await tester.pump();
      await finger.up();
      await tester.pump();
      expect(hasFocus(tester), isFalse);
    });
  });

  group('a screen reader', () {
    testWidgets('gets both texts with the Input, and nothing with a Button', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        page(
          FieldScope(
            label: 'Daily limit',
            description: 'Sessions stop at this amount.',
            error: 'Enter an amount.',
            required: true,
            child: SizedBox(
              width: 400,
              child: PmInputGroup(
                input: const PmInput(value: '25'),
                start: r'$',
                end: 'per day',
                startButtons: [small('Before')],
                endButtons: [small('Reset')],
              ),
            ),
          ),
        ),
      );
      final field = announcedAs(tester, 'Daily limit');
      expect(field.hint, r'$ per day Enter an amount.');
      expect(field.validationResult, SemanticsValidationResult.invalid);
      expect(field.flagsCollection.isRequired.toBoolOrNull(), isTrue);
      for (final label in ['Before', 'Reset']) {
        final data = announcedAs(tester, label);
        expect(data.hint, '');
        expect(data.validationResult, SemanticsValidationResult.none);
        expect(data.flagsCollection.isRequired.toBoolOrNull(), isNull);
        expect(data.flagsCollection.isEnabled.toBoolOrNull(), isTrue);
      }
      // Nothing beside these three speaks.
      expect([
        for (final node in allAnnounced(tester))
          if (node.label.isNotEmpty) node.label,
      ], unorderedEquals(['Before', 'Daily limit', 'Reset']));
      semantics.dispose();
    });

    testWidgets('gets nothing of a text that is empty', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        show(
          const PmInputGroup(
            input: limit,
            start: '',
            end: '',
            startButtons: [],
            endButtons: [],
          ),
        ),
      );
      expect(tester.getSize(input).width, 400 - 2 * 16);
      expect(announcedAs(tester, 'Daily limit').hint, '');
      semantics.dispose();
    });

    for (final direction in TextDirection.values) {
      testWidgets('and Tab go as one sees it, ${direction.name}', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: limit,
              start: r'$',
              startButtons: [small('One'), small('Two')],
              endButtons: [small('Three'), small('Four')],
            ),
            width: 700,
            direction: direction,
          ),
        );
        const order = ['One', 'Two', 'Daily limit', 'Three', 'Four'];
        final byTab = <String?>[];
        for (final _ in order) {
          await tab(tester);
          byTab.add(focusedLabel(tester));
        }
        expect(byTab, order);
        expect([
          for (final node in tester.semantics.simulatedAccessibilityTraversal())
            node.label,
        ], order);
        final places = [
          for (final label in order)
            tester.getCenter(label == 'Daily limit' ? input : button(label)).dx,
        ];
        final sorted = [...places]..sort();
        expect(
          places,
          direction == TextDirection.ltr ? sorted : sorted.reversed,
        );
        semantics.dispose();
      });
    }
  });

  group('what changes in it', () {
    for (final direction in TextDirection.values) {
      for (final isKeyed in [true, false]) {
        // What the finger that holds "Save" tells when it lets go, after the Buttons have become others.
        for (final (name, side, before, after, told)
            in <(String, String, List<String>, List<String>, List<String>)>[
              ('goes', 'start', ['Save', 'Wipe'], ['Wipe'], []),
              ('goes', 'end', ['Wipe', 'Save'], ['Wipe'], []),
              ('becomes another one', 'start', ['Save'], ['Wipe'], []),
              ('becomes another one', 'end', ['Save'], ['Wipe'], []),
              (
                'changes places',
                'start',
                ['Save', 'Wipe'],
                ['Wipe', 'Save'],
                [],
              ),
              ('changes places', 'end', ['Save', 'Wipe'], ['Wipe', 'Save'], []),
              (
                'makes room for another one',
                'end',
                ['Save'],
                ['Save', 'M'],
                [],
              ),
              ('stays', 'start', ['Save'], ['Save', 'More'], ['Save']),
              ('stays', 'end', ['Save'], ['More', 'Save'], ['Save']),
            ]) {
          // Without a key, one that stands elsewhere now is another one.
          final tells =
              isKeyed || before.indexOf('Save') == after.indexOf('Save')
              ? told
              : const <String>[];
          testWidgets('may be a Button at the $side that is held and $name, '
              '${isKeyed ? 'with' : 'without'} a key, ${direction.name}', (
            tester,
          ) async {
            final heard = <String>[];
            Widget at(List<String> names) {
              final buttons = [
                for (final name in names)
                  PmButton(
                    key: isKeyed ? ValueKey(name) : null,
                    label: name,
                    size: PmButtonSize.sm,
                    onPress: () => heard.add(name),
                  ),
              ];
              return show(
                PmInputGroup(
                  input: limit,
                  startButtons: side == 'start' ? buttons : null,
                  endButtons: side == 'end' ? buttons : null,
                ),
                direction: direction,
              );
            }

            await tester.pumpWidget(at(before));
            final finger = await tester.startGesture(
              tester.getCenter(button('Save')),
            );
            await tester.pump(ms80);
            await tester.pumpWidget(at(after));
            await finger.up();
            await tester.pumpAndSettle();
            expect(heard, tells);
            // The next press is one again.
            heard.clear();
            await tester.tap(button(after.first));
            expect(heard, [after.first]);
          });
        }
      }
    }

    testWidgets('may be the text of a Button that is held and has a key', (
      tester,
    ) async {
      final told = <String>[];
      Widget at(String time) => show(
        PmInputGroup(
          input: limit,
          startButtons: [
            PmButton(
              key: const ValueKey('stop'),
              label: 'Stop $time',
              size: PmButtonSize.sm,
              onPress: () => told.add(time),
            ),
          ],
        ),
      );
      await tester.pumpWidget(at('0:01'));
      final finger = await tester.startGesture(
        tester.getCenter(find.byType(PmButton)),
      );
      await tester.pumpWidget(at('0:02'));
      await finger.up();
      expect(told, ['0:02']);
    });

    testWidgets('leaves the focus and the text alone', (tester) async {
      final semantics = tester.ensureSemantics();
      Widget bare() =>
          show(PmInputGroup(input: limit, endButtons: [small('Reset')]));
      await tester.pumpWidget(bare());
      await tester.tapAt(tester.letterAt(1));
      await tester.pump(kDoubleTapTimeout);
      final state = tester.editable;
      // Everything that can come beside it.
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            start: r'$',
            startIcon: const BoxIcon(),
            startButtons: [small('Before')],
            end: 'per day',
            endIcon: icon,
            endButtons: [small('Reset')],
          ),
          width: 600,
        ),
      );
      expect(tester.editable, same(state));
      expect(hasFocus(tester), isTrue);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 1));
      await tab(tester);
      expect(focusedLabel(tester), 'Reset');
      // The Button keeps its focus when the text before it goes.
      await tester.pumpWidget(bare());
      await tester.pump();
      expect(focusedLabel(tester), 'Reset');
      semantics.dispose();
    });

    testWidgets('leaves the focus to a Button between two texts', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        show(PmInputGroup(input: limit, startButtons: [small('Before')])),
      );
      await tab(tester);
      expect(focusedLabel(tester), 'Before');
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            startButtons: [small('Before')],
            start: r'$',
            end: 'per day',
            endButtons: [small('Behind')],
          ),
          width: 600,
        ),
      );
      await tester.pump();
      expect(focusedLabel(tester), 'Before');
      semantics.dispose();
    });

    testWidgets('may be the Input, whose state the frame takes over', (
      tester,
    ) async {
      final told = <String>[];
      Widget at(String name, {bool invalid = false, bool disabled = false}) =>
          show(
            PmInputGroup(
              input: PmInput(
                key: ValueKey(name),
                label: name,
                invalid: invalid,
                disabled: disabled,
              ),
              end: 'per day',
              endButtons: [small('Reset', onPress: () => told.add(name))],
            ),
          );
      await tester.pumpWidget(at('one'));
      await tester.tap(input);
      await tester.pumpAndSettle();
      expect(drawnBy(inputGroup).first.color, light.ring);
      // Nothing of the first one is left, from the first frame of the second one on.
      await tester.pumpWidget(at('two', disabled: true));
      await tester.tap(button('Reset'), warnIfMissed: false);
      expect(told, isEmpty);
      await tester.pumpAndSettle();
      expect(drawnBy(inputGroup).first.color, light.border);
      // The Buttons work from the first frame of the third one on.
      await tester.pumpWidget(at('three', invalid: true));
      final x = tester.getTopLeft(caret).dx;
      await tester.tap(button('Reset'));
      expect(told, ['three']);
      for (var moment = 0; moment < 30; moment++) {
        await tester.pump(ms16);
        expect(tester.getTopLeft(caret).dx, x);
      }
      await tester.tapAt(tester.getCenter(find.text('per day')));
      await tester.pump();
      expect(hasFocus(tester), isTrue);
      expect(tester.takeException(), isNull);
    });

    testWidgets('may be the focus node of the Input', (tester) async {
      final nodes = [FocusNode(), FocusNode()];
      addTearDown(() {
        for (final node in nodes) {
          node.dispose();
        }
      });
      Widget at(FocusNode node) => show(
        PmInputGroup(
          input: PmInput(label: 'Limit', value: '25', focusNode: node),
          end: 'per day',
        ),
      );
      Future<void> press() async {
        await tester.tapAt(tester.getCenter(find.text('per day')));
        await tester.pumpAndSettle();
      }

      await tester.pumpWidget(at(nodes[0]));
      await press();
      expect(nodes[0].hasFocus, isTrue);
      await tester.pumpWidget(at(nodes[1]));
      await tester.pumpAndSettle();
      expect(nodes[1].hasFocus, isTrue);
      expect(drawnBy(inputGroup).first.color, light.ring);
      nodes[1].unfocus();
      await tester.pumpAndSettle();
      expect(drawnBy(inputGroup).first.color, light.border);
      await press();
      expect(nodes[1].hasFocus, isTrue);
      expect(nodes[0].hasFocus, isFalse);
    });

    testWidgets('may be all of it, in the middle of a movement', (
      tester,
    ) async {
      final key = GlobalKey();
      Widget at(Alignment place, PmInput input) => page(
        Align(
          key: ValueKey(place),
          alignment: place,
          child: SizedBox(
            width: 400,
            child: PmInputGroup(
              key: key,
              input: input,
              startButtons: [small('Before')],
              end: 'per day',
            ),
          ),
        ),
      );
      await tester.pumpWidget(at(Alignment.topLeft, limit));
      final x = tester.getTopLeft(caret).dx;
      await tester.pumpWidget(at(Alignment.topLeft, wrong));
      await tester.pump(const Duration(milliseconds: 75));
      // Into another place, where it goes on.
      await tester.pumpWidget(at(Alignment.bottomLeft, wrong));
      expect(tester.getTopLeft(caret).dx - x, closeTo(-6, 0.01));
      await tester.pump(const Duration(milliseconds: 75));
      expect(tester.getTopLeft(caret).dx - x, closeTo(6, 0.01));
      await tester.pumpWidget(const SizedBox.shrink());
      expect(tester.takeException(), isNull);
    });
  });
}
