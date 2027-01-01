// What the cases of design/components/button.json cannot say.

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/field_scope.dart';
import 'package:pickman/src/shared/spinner_ring.dart';
import 'package:pickman/src/theme/report.dart';

import '../shared/stage.dart';

const light = PmColors.light;

/// The spring `swap` after 50 ms, from design/vectors/springs.json.
const swapAfter50 = 0.437866;

final button = find.byType(PmButton);

void main() {
  /// How often the Button was pressed.
  late int presses;
  setUp(() => presses = 0);

  Widget save({
    Key? key,
    PmButtonVariant variant = PmButtonVariant.primary,
    PmButtonSize size = PmButtonSize.md,
    bool loading = false,
    bool disabled = false,
    Widget? icon,
    FocusNode? focusNode,
  }) => PmButton(
    key: key,
    label: 'Save',
    variant: variant,
    size: size,
    loading: loading,
    disabled: disabled,
    icon: icon,
    focusNode: focusNode,
    onPress: () => presses++,
  );

  group('its press area', () {
    testWidgets('reaches 4 out of a small Button, which is 40 high', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(size: PmButtonSize.sm)));
      final rect = tester.getRect(button);
      expect(rect.height, 40);
      await tester.tapAt(rect.bottomCenter + const Offset(0, 3));
      expect(presses, 1);
      await tester.tapAt(rect.topCenter - const Offset(0, 3));
      expect(presses, 2);
      await tester.tapAt(rect.bottomCenter + const Offset(0, 5));
      expect(presses, 2);
    });

    testWidgets('reaches out of all four sides of a small icon Button', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(save(size: PmButtonSize.iconSm, icon: const PmIcon(PmIcons.eye))),
      );
      final rect = tester.getRect(button);
      expect(rect.size, const Size(40, 40));
      await tester.tapAt(rect.centerLeft - const Offset(3, 0));
      await tester.tapAt(rect.bottomRight + const Offset(3, 3));
      expect(presses, 2);
      await tester.tapAt(rect.centerLeft - const Offset(5, 0));
      expect(presses, 2);
    });

    testWidgets('ends at the edge of a Button that is large enough', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(size: PmButtonSize.lg)));
      final rect = tester.getRect(button);
      expect(rect.height, 56);
      await tester.tapAt(rect.bottomCenter + const Offset(0, 1));
      expect(presses, 0);
    });
  });

  group('a mouse and a finger', () {
    for (final kind in [PointerDeviceKind.mouse, PointerDeviceKind.stylus]) {
      testWidgets('${kind.name}: hover shows while it is over the Button', (
        tester,
      ) async {
        await tester.pumpWidget(app(save(variant: PmButtonVariant.secondary)));
        expect(fillOf(button), light.card);
        final at = tester.getCenter(button);
        final pointer = await hoverOver(tester, at, kind: kind);
        await tester.pump(ms160);
        expect(fillOf(button), light.hover);
        await pointer.moveTo(Offset.zero);
        await tester.pump();
        await tester.pump(ms160);
        expect(fillOf(button), light.card);
      });
    }

    testWidgets('a finger shows no hover, neither during the press nor after', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(variant: PmButtonVariant.secondary)));
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.pressed);
      await finger.up();
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.card);
      expect(presses, 1);
    });

    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      testWidgets(
        '${kind.name}: nothing is pressed when it leaves before it lets go',
        (tester) async {
          await tester.pumpWidget(
            app(save(variant: PmButtonVariant.secondary)),
          );
          final rect = tester.getRect(button);
          final pointer = await tester.startGesture(rect.center, kind: kind);
          await tester.pump();
          await tester.pump(ms160);
          expect(fillOf(button), light.pressed);
          await pointer.moveTo(rect.bottomCenter + const Offset(0, 5));
          await tester.pump();
          await tester.pump(ms160);
          expect(fillOf(button), light.card);
          await pointer.up();
          expect(presses, 0);
        },
      );

      testWidgets(
        '${kind.name}: it is pressed when it lets go elsewhere in the Button',
        (tester) async {
          await tester.pumpWidget(app(SizedBox(width: 300, child: save())));
          final rect = tester.getRect(button);
          expect(rect.width, 300);
          final pointer = await tester.startGesture(
            rect.centerLeft + const Offset(20, 0),
            kind: kind,
          );
          await pointer.moveTo(rect.centerRight - const Offset(20, 0));
          await tester.pump(ms160);
          await pointer.up();
          expect(presses, 1);
        },
      );
    }

    testWidgets('the second button of a mouse presses nothing', (tester) async {
      await tester.pumpWidget(app(save(variant: PmButtonVariant.secondary)));
      final mouse = await tester.startGesture(
        tester.getCenter(button),
        kind: PointerDeviceKind.mouse,
        buttons: kSecondaryMouseButton,
      );
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.hover);
      await mouse.up();
      expect(presses, 0);
    });

    testWidgets('a Button that goes while it is pressed breaks nothing', (
      tester,
    ) async {
      await tester.pumpWidget(app(save()));
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump();
      await tester.pumpWidget(app(const SizedBox.shrink()));
      await finger.moveBy(const Offset(0, 5));
      await finger.up();
      expect(tester.takeException(), isNull);
      expect(presses, 0);
    });

    testWidgets('it presses only where it stands when the pointer lets go', (
      tester,
    ) async {
      Widget at(double x) => app(
        Align(
          alignment: Alignment.topLeft,
          child: Padding(
            padding: EdgeInsets.only(left: x),
            child: save(key: const ValueKey('save')),
          ),
        ),
      );
      await tester.pumpWidget(at(0));
      final width = tester.getSize(button).width;
      final start = tester.getCenter(button);
      for (final (moved, count) in [
        // Still under the finger, and then away from it.
        (width / 4, 1),
        (width, 0),
      ]) {
        presses = 0;
        await tester.pumpWidget(at(0));
        final finger = await tester.startGesture(start);
        await tester.pumpWidget(at(moved));
        await finger.up();
        await tester.pump();
        expect(presses, count, reason: 'moved by $moved');
      }

      // The finger goes after it.
      presses = 0;
      await tester.pumpWidget(at(0));
      await tester.pumpAndSettle();
      final rest = fillOf(button);
      final finger = await tester.startGesture(start);
      await tester.pumpWidget(at(width));
      await finger.moveBy(const Offset(2, 0));
      await tester.pumpAndSettle();
      expect(fillOf(button), rest, reason: 'the finger is beside it');
      await finger.moveTo(tester.getCenter(button));
      await tester.pumpAndSettle();
      expect(fillOf(button), isNot(rest));
      await finger.up();
      expect(presses, 1);
    });

    testWidgets(
      'a press is lost when the Button is disabled or busy before the '
      'pointer lets go, and stays so',
      (tester) async {
        for (final (disabled, loading) in [(true, false), (false, true)]) {
          await tester.pumpWidget(app(save()));
          final finger = await tester.startGesture(tester.getCenter(button));
          await tester.pumpWidget(
            app(save(disabled: disabled, loading: loading)),
          );
          await tester.pump(ms50);
          await tester.pumpWidget(app(save()));
          await finger.up();
          await tester.pumpAndSettle();
          expect(presses, 0, reason: 'disabled $disabled, loading $loading');
        }
        await tester.tap(button);
        expect(presses, 1);
      },
    );

    testWidgets('a second finger does not end the look of the first', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(variant: PmButtonVariant.secondary)));
      final first = await tester.startGesture(tester.getCenter(button));
      final second = await tester.startGesture(
        tester.getCenter(button) + const Offset(10, 0),
      );
      await second.up();
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.pressed);
      await first.up();
      expect(presses, 1);
    });

    testWidgets('it shrinks to 0.97 while it is pressed', (tester) async {
      await tester.pumpWidget(app(save()));
      final label = find.text('Save');
      final wide = tester.getRect(label).width;
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pumpAndSettle();
      expect(tester.getRect(label).width, closeTo(wide * 0.97, 0.001));
      expect(tester.getSize(button).height, 48);
      await finger.up();
      await tester.pumpAndSettle();
      expect(tester.getRect(label).width, closeTo(wide, 0.001));
    });

    testWidgets('under reduced motion it has its size in the next frame', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(), reduced: true));
      final label = find.text('Save');
      final wide = tester.getRect(label).width;
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump();
      expect(tester.getRect(label).width, closeTo(wide * 0.97, 0.001));
      await finger.up();
    });
  });

  group('in a list that scrolls', () {
    Widget list() => app(
      ListView(
        children: [
          Center(child: save(variant: PmButtonVariant.secondary)),
          const SizedBox(height: 2000),
        ],
      ),
    );

    testWidgets('it shows its pressed look before it acts', (tester) async {
      await tester.pumpWidget(list());
      final wide = tester.getRect(find.text('Save')).width;
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump();
      // Flutter itself would report this press only after 100 ms.
      await tester.pump(ms50);
      expect(presses, 0);
      expect(tester.getRect(find.text('Save')).width, lessThan(wide * 0.99));
      expect(fillOf(button), isNot(light.card));
      await finger.up();
      expect(presses, 1);
    });

    testWidgets('a Button that goes while it is pressed breaks nothing', (
      tester,
    ) async {
      await tester.pumpWidget(list());
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump(ms50);
      await tester.pumpWidget(app(const SizedBox.shrink()));
      await finger.moveBy(const Offset(0, 5));
      await finger.up();
      expect(tester.takeException(), isNull);
      expect(presses, 0);
    });

    testWidgets('a finger that scrolls presses nothing', (tester) async {
      await tester.pumpWidget(list());
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump(ms50);
      await finger.moveBy(const Offset(0, -20));
      await finger.moveBy(const Offset(0, -10));
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.card);
      await finger.up();
      expect(presses, 0);
    });

    // The finger stays where the Button was at first, so leaving its place is not what ends the look.
    // Flutter reports a press after 100 ms: a list may take the finger over before that and after it.
    for (final axis in Axis.values) {
      for (final wait in [0, 50, 120]) {
        testWidgets(
          '${axis.name}: the pressed look ends when the list takes the finger over after $wait ms',
          (tester) async {
            final isSideways = axis == Axis.horizontal;
            await tester.pumpWidget(
              app(
                SizedBox(
                  width: 400,
                  height: isSideways ? 56 : 200,
                  child: ListView(
                    scrollDirection: axis,
                    children: [
                      SizedBox(
                        width: 300,
                        child: save(
                          variant: PmButtonVariant.secondary,
                          size: PmButtonSize.lg,
                        ),
                      ),
                      const SizedBox.square(dimension: 2000),
                    ],
                  ),
                ),
              ),
            );
            final first = tester.getRect(button);
            final wide = tester.getRect(find.text('Save')).width;
            final way = isSideways ? const Offset(-8, 0) : const Offset(0, -8);
            // From 25 on one side of the middle to 23 on the other.
            final start = first.center - way * (25 / 8);
            final finger = await tester.startGesture(start);
            await tester.pump(Duration(milliseconds: wait));
            for (var i = 0; i < 6; i++) {
              await finger.moveBy(way);
              await tester.pump(ms16);
            }
            expect(first.contains(start + way * 6), isTrue);
            expect(tester.getRect(button).topLeft, isNot(first.topLeft));
            // The finger rests on the list.
            await tester.pump(const Duration(seconds: 1));
            await tester.pump(const Duration(seconds: 1));
            expect(fillOf(button), light.card);
            expect(tester.getRect(find.text('Save')).width, wide);
            await finger.up();
            await tester.pumpAndSettle();
            expect(presses, 0);
          },
        );
      }
    }
  });

  group('the keyboard', () {
    testWidgets('Tab reaches it, and Enter and Space press it', (tester) async {
      await tester.pumpWidget(app(save()));
      await tab(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(presses, 1);
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      expect(presses, 2);
      await tester.sendKeyEvent(LogicalKeyboardKey.numpadEnter);
      expect(presses, 3);
    });

    testWidgets('a key that is held down presses once', (tester) async {
      await tester.pumpWidget(app(save()));
      await tab(tester);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.enter);
      expect(presses, 1);
      await tester.sendKeyRepeatEvent(LogicalKeyboardKey.enter);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.enter);
      expect(presses, 1);
    });

    testWidgets('Enter with Control is left to the application', (
      tester,
    ) async {
      await tester.pumpWidget(app(save()));
      await tab(tester);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      expect(presses, 0);
    });

    testWidgets('takes the focus of a node of the application', (tester) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await tester.pumpWidget(app(save(focusNode: node)));
      node.requestFocus();
      await tester.pump();
      expect(node.hasPrimaryFocus, isTrue);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(presses, 1);
      // From one node to its own and back, nothing is left behind.
      await tester.pumpWidget(app(save()));
      await tester.pumpWidget(app(save(focusNode: node)));
      node.requestFocus();
      await tester.pump();
      expect(node.hasPrimaryFocus, isTrue);
    });
  });

  group('the focus line', () {
    testWidgets('shows after Tab: 2 wide, 2 outside the edge', (tester) async {
      await tester.pumpWidget(app(save()));
      expect(ringOf(button), isNull);
      await tab(tester);
      final (:shape, :color, :width) = ringOf(button)!;
      expect((color, width), (light.ring, 2));
      final edge = Offset.zero & tester.getSize(button);
      // The middle of the line: the gap of 2 and half of its width.
      expect(shape.outerRect, edge.inflate(3));
      // Its outer edge has the corner of the part plus 4.
      expect(shape.tlRadiusX + 1, PmRadius.base.full + 4);
    });

    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      testWidgets('${kind.name}: a press shows none', (tester) async {
        final node = FocusNode();
        addTearDown(node.dispose);
        await tester.pumpWidget(app(save(focusNode: node)));
        await tester.tapAt(tester.getCenter(button), kind: kind);
        await tester.pump();
        expect(node.hasPrimaryFocus, isTrue);
        expect(ringOf(button), isNull);
      });
    }

    testWidgets('goes with a tap on a Button that had it', (tester) async {
      await tester.pumpWidget(app(save()));
      await tab(tester);
      expect(ringOf(button), isNotNull);
      await tester.tap(button);
      await tester.pump();
      expect(ringOf(button), isNull);
    });

    testWidgets('shows when a Tab that is held down comes round to a Button', (
      tester,
    ) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await tester.pumpWidget(
        app(
          Column(
            children: [
              save(focusNode: node),
              PmButton(label: 'Close', onPress: () {}),
            ],
          ),
        ),
      );
      final first = button.first;
      await tester.tap(first, kind: PointerDeviceKind.mouse);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      expect(node.hasFocus, isFalse);
      await tester.sendKeyRepeatEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      expect(node.hasPrimaryFocus, isTrue);
      expect(ringOf(first), isNotNull);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.tab);
    });

    group(
      'when the user goes to another window with Alt+Tab and comes back',
      () {
        /// Flutter takes the focus away with the window, and gives it back. Alt was the last key.
        Future<void> goAwayAndBack(WidgetTester tester) async {
          FocusManager.instance
              .listenToApplicationLifecycleChangesIfSupported();
          await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
          tester.binding.handleAppLifecycleStateChanged(
            AppLifecycleState.inactive,
          );
          await tester.pump();
          expect(ringOf(button), isNull);
          tester.binding.handleAppLifecycleStateChanged(
            AppLifecycleState.resumed,
          );
          await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
          await tester.pump();
        }

        final windows = TargetPlatformVariant.only(TargetPlatform.windows);

        testWidgets('it does not appear on a Button that was clicked', (
          tester,
        ) async {
          final node = FocusNode();
          addTearDown(node.dispose);
          await tester.pumpWidget(app(save(focusNode: node)));
          await tester.tap(button, kind: PointerDeviceKind.mouse);
          await goAwayAndBack(tester);
          expect(node.hasPrimaryFocus, isTrue);
          expect(ringOf(button), isNull);
          // A key that brings the focus later shows it as ever.
          node.unfocus();
          await tester.pump();
          await tab(tester);
          expect(node.hasPrimaryFocus, isTrue);
          expect(ringOf(button), isNotNull);
        }, variant: windows);

        testWidgets('it is there again on a Button that had it', (
          tester,
        ) async {
          await tester.pumpWidget(app(save()));
          await tab(tester);
          await goAwayAndBack(tester);
          expect(ringOf(button), isNotNull);
        }, variant: windows);
      },
    );
  });

  group('loading', () {
    testWidgets(
      'the Spinner grows from no width and moves the label, and the focus stays',
      (tester) async {
        final semantics = tester.ensureSemantics();
        final node = FocusNode();
        addTearDown(node.dispose);
        await tester.pumpWidget(app(save(focusNode: node)));
        await tab(tester);
        double before() =>
            tester.getRect(find.text('Save')).left -
            tester.getRect(button).left;
        expect(before(), 20);
        expect(announced(tester, button).value, '');

        await tester.pumpWidget(app(save(focusNode: node, loading: true)));
        expect(before(), 20);
        await tester.pump(ms50);
        // The Spinner of 16 and the gap of 8.
        expect(before(), closeTo(20 + 24 * swapAfter50, 0.01));
        await tester.pump(const Duration(seconds: 2));
        expect(before(), 20 + 24);
        expect(node.hasPrimaryFocus, isTrue);
        final data = announced(tester, button);
        expect((data.label, data.value), ('Save', 'Loading'));

        await tester.pumpWidget(app(save(focusNode: node)));
        await tester.pumpAndSettle();
        expect(before(), 20);
        expect(announced(tester, button).value, '');
        expect(tester.binding.hasScheduledFrame, isFalse);
        semantics.dispose();
      },
    );

    testWidgets('the Spinner is there at once under reduced motion', (
      tester,
    ) async {
      await tester.pumpWidget(app(save(), reduced: true));
      await tester.pumpWidget(app(save(loading: true), reduced: true));
      final label = tester.getRect(find.text('Save'));
      expect(label.left - tester.getRect(button).left, 20 + 24);
    });

    testWidgets('it says the word of the theme', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(save(loading: true), words: german));
      expect(announced(tester, button).value, 'Lädt');
      semantics.dispose();
    });

    testWidgets('a Button that does not load is not announced as busy', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(save()));
      expect(announced(tester, button).value, '');
      semantics.dispose();
    });

    testWidgets('a press does nothing and does not look like one', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(save(variant: PmButtonVariant.secondary, loading: true)),
      );
      final finger = await tester.startGesture(tester.getCenter(button));
      await tester.pump();
      await tester.pump(ms160);
      expect(fillOf(button), light.card);
      await finger.up();
      expect(presses, 0);
    });

    testWidgets('in an icon size the Spinner takes the place of the icon', (
      tester,
    ) async {
      const eye = PmIcon(PmIcons.eye);
      Widget show({required bool loading}) =>
          app(save(size: PmButtonSize.iconSm, icon: eye, loading: loading));
      await tester.pumpWidget(show(loading: true));
      expect(find.byWidget(eye), findsNothing);
      expect(tester.getSize(button), const Size(40, 40));
      await tester.pumpWidget(show(loading: false));
      await tester.pumpAndSettle();
      expect(find.byWidget(eye), findsOneWidget);
      expect(tester.getSize(button), const Size(40, 40));
    });
  });

  group('its label', () {
    const long = 'Save changes and run the tests of every project';

    testWidgets('ends with an ellipsis where the room is too small', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(const SizedBox(width: 200, child: PmButton(label: long))),
      );
      final text = tester.renderObject<RenderParagraph>(find.text(long));
      expect(text.overflow, TextOverflow.ellipsis);
      expect(text.didExceedMaxLines, isTrue);
      expect(tester.getSize(button), const Size(200, 48));
      // Between the paddings of 20.
      expect(text.size.width, 160);
      expect(announced(tester, button).label, long);
      semantics.dispose();
    });

    testWidgets('draws the ellipsis alone when not even one letter fits', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      for (final direction in TextDirection.values) {
        for (final room in [8.0, 14.0, 22.0, 28.0]) {
          await tester.pumpWidget(
            app(
              SizedBox(
                width: 40 + room,
                child: const PmButton(label: long),
              ),
              direction: direction,
            ),
          );
          final place = tester.getRect(find.text(long));
          final shown = await shownBy(tester);
          // Each letter is a square of 14. Below 28 only the ellipsis is drawn.
          expect(shown.at(place.center), PmColors.light.primaryOn);
          if (room == 22) {
            expect(
              shown.at(place.centerLeft + const Offset(2, 0)),
              PmColors.light.primaryFill,
            );
            expect(
              shown.at(place.centerRight - const Offset(2, 0)),
              PmColors.light.primaryFill,
            );
          }
          if (room == 28) {
            expect(
              shown.at(place.centerLeft + const Offset(2, 0)),
              PmColors.light.primaryOn,
            );
            expect(
              shown.at(place.centerRight - const Offset(2, 0)),
              PmColors.light.primaryOn,
            );
          }
          expect(announced(tester, button).label, long);
        }
      }
      semantics.dispose();
    });

    testWidgets(
      'leaves the Button as wide as its content where there is room',
      (tester) async {
        await tester.pumpWidget(app(save()));
        final wide = Size(tester.getSize(find.text('Save')).width + 40, 48);
        expect(tester.getSize(button), wide);
        // A row sets no limit to what stands in it.
        await tester.pumpWidget(app(Row(children: [save()])));
        expect(tester.getSize(button), wide);
      },
    );

    testWidgets('makes the Button higher when the user has large text', (
      tester,
    ) async {
      tester.platformDispatcher.textScaleFactorTestValue = 3;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpWidget(app(save()));
      expect(tester.getSize(button).height, 60);
    });

    testWidgets('is underlined in a link under the pointer', (tester) async {
      await tester.pumpWidget(app(save(variant: PmButtonVariant.link)));
      TextStyle style() =>
          tester.renderObject<RenderParagraph>(find.text('Save')).text.style!;
      expect(style().decoration, isNot(TextDecoration.underline));
      expect(style().color, light.primaryText);
      await hoverOver(tester, tester.getCenter(button));
      await tester.pump(ms160);
      expect(style().decoration, TextDecoration.underline);
      expect(fillOf(button), isNull);
    });
  });

  group('its icon', () {
    /// Every line that is reported while [show] is drawn.
    Future<List<String>> reportsOf(WidgetTester tester, Widget show) async {
      forgetReports();
      final said = <String>[];
      final before = debugPrint;
      debugPrint = (line, {wrapWidth}) => said.add(line!);
      try {
        await tester.pumpWidget(app(show));
      } finally {
        debugPrint = before;
      }
      return said;
    }

    testWidgets('is asked for in debug builds when an icon size has none', (
      tester,
    ) async {
      for (final size in [
        PmButtonSize.iconSm,
        PmButtonSize.icon,
        PmButtonSize.iconLg,
      ]) {
        expect(await reportsOf(tester, save(size: size)), [
          'pickman: PmButton "Save": the size ${size.name} shows only an icon, and there is none.',
        ]);
        expect(
          await reportsOf(
            tester,
            save(size: size, icon: const PmIcon(PmIcons.eye)),
          ),
          isEmpty,
        );
      }
      expect(await reportsOf(tester, save()), isEmpty);
    });

    testWidgets('has the size and the colour that the contract says', (
      tester,
    ) async {
      Color? color;
      double? size;
      final own = Builder(
        builder: (context) {
          color = IconTheme.of(context).color;
          size = IconTheme.of(context).size;
          return const SizedBox.square(dimension: 30);
        },
      );
      await tester.pumpWidget(
        app(
          save(
            variant: PmButtonVariant.outline,
            size: PmButtonSize.sm,
            icon: own,
          ),
        ),
      );
      expect((color, size), (light.foreground, 14));
      expect(
        tester.getRect(find.byWidget(own)).size,
        within(distance: 0.001, from: const Size(14, 14)),
      );
      // 14 and the gap of 6.
      expect(
        tester.getRect(find.text('Save')).left - tester.getRect(button).left,
        12 + 14 + 6,
      );
    });
  });

  group('at a text size of 200%', () {
    Widget twice(Widget child) => app(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2)),
        child: child,
      ),
    );
    final part = find.byType(PmIcon);
    final ring = find.byType(SpinnerRing);

    testWidgets('its icon and its Spinner are twice as large', (tester) async {
      for (final (size, side) in [
        (PmButtonSize.sm, 28.0),
        (PmButtonSize.md, 32.0),
        (PmButtonSize.lg, 32.0),
      ]) {
        const eye = PmIcon(PmIcons.eye);
        await tester.pumpWidget(
          twice(
            save(key: ValueKey(size), size: size, icon: eye, loading: true),
          ),
        );
        for (final one in [part, ring]) {
          final Rect(:width, :height) = tester.getRect(one);
          expect(width, closeTo(side, 0.001), reason: '$size');
          expect(height, closeTo(side, 0.001), reason: '$size');
        }
        // The gap behind the Spinner is the one it had.
        expect(
          tester.getRect(part).left - tester.getRect(ring).right,
          closeTo(size == PmButtonSize.sm ? 6 : 8, 0.001),
        );
      }
    });

    testWidgets('in the icon sizes it stays a circle around its icon', (
      tester,
    ) async {
      for (final (size, side) in [
        (PmButtonSize.iconSm, 40.0),
        (PmButtonSize.icon, 48.0),
        (PmButtonSize.iconLg, 56.0),
      ]) {
        const eye = PmIcon(PmIcons.eye);
        for (final loading in [false, true]) {
          await tester.pumpWidget(
            twice(
              save(
                key: ValueKey((size, loading)),
                size: size,
                icon: eye,
                loading: loading,
              ),
            ),
          );
          expect(tester.getSize(button), Size.square(side));
          final drawn = tester.getRect(loading ? ring : part);
          expect(drawn.width, closeTo(32, 0.001));
          expect(drawn.center, tester.getCenter(button));
        }
      }
    });
  });

  group('disabled', () {
    testWidgets('it is dimmed, shows no state and takes no press', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(save(variant: PmButtonVariant.secondary, disabled: true)),
      );
      double opacity() => tester.widget<Opacity>(find.byType(Opacity)).opacity;
      expect(opacity(), PmOpacity.base.disabled);
      await hoverOver(tester, tester.getCenter(button));
      await tester.pump(ms160);
      expect(fillOf(button), light.card);
      await tester.tap(button);
      expect(presses, 0);
      await tester.pumpWidget(app(save(variant: PmButtonVariant.secondary)));
      expect(opacity(), 1);
    });

    testWidgets(
      'a Field around it disables it, does not dim it, and is announced with it',
      (tester) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          app(
            FieldScope(
              label: 'Accent colour',
              description: 'Of the whole application.',
              error: 'Choose one.',
              disabled: true,
              child: save(),
            ),
          ),
        );
        expect(tester.widget<Opacity>(find.byType(Opacity)).opacity, 1);
        expect(
          announced(tester, button),
          isSemantics(
            label: 'Save',
            hint: 'Choose one.',
            isEnabled: false,
            validationResult: SemanticsValidationResult.invalid,
          ),
        );
        await tester.tap(button);
        expect(presses, 0);
        semantics.dispose();
      },
    );
  });

  testWidgets('a change of the mode shows at once, also on the way', (
    tester,
  ) async {
    const secondary = PmButtonVariant.secondary;
    await tester.pumpWidget(app(save(variant: secondary)));
    await hoverOver(tester, tester.getCenter(button));
    await tester.pump(ms80);
    await tester.pumpWidget(app(save(variant: secondary), mode: PmMode.dark));
    expect(fillOf(button), PmColors.dark.hover);
  });
}
