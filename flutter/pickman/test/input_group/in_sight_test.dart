// An Input Group without room for all of its Buttons: what has the focus is in sight.

import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/theme/press_reach.dart';

import '../popover/application.dart'
    show Setting, SettingState, focusedNow, light;
import '../shared/stage.dart';
import 'input_group_test.dart'
    show button, hasFocus, icon, inputGroup, limit, show;

/// The names of the Buttons, in the order in which one sees them. Each is 40 wide.
const names = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5'];

void main() {
  final told = <String>[];
  setUp(told.clear);

  /// The focus of the last Button.
  late FocusNode last;
  setUp(() {
    last = FocusNode();
    addTearDown(last.dispose);
  });

  PmButton small(String name, {bool disabled = false}) => PmButton(
    label: name,
    focusNode: name == names.last ? last : null,
    icon: icon,
    size: PmButtonSize.iconSm,
    disabled: disabled,
    onPress: () => told.add(name),
  );

  /// The first Buttons stand at the start, as many as [start] says, and all the others at the end.
  Widget six({
    int start = 0,
    int count = 6,
    Set<String> disabled = const {},
    PmInput input = limit,
  }) {
    final all = [
      for (final name in names.take(count))
        small(name, disabled: disabled.contains(name)),
    ];
    return PmInputGroup(
      input: input,
      startButtons: all.sublist(0, start),
      endButtons: all.sublist(start),
    );
  }

  /// How far something stands from the edge of the frame at which the row starts.
  double from(WidgetTester tester, Finder what) {
    final frame = tester.getRect(inputGroup);
    final own = tester.getRect(what);
    final isMirrored =
        Directionality.of(tester.element(inputGroup)) == TextDirection.rtl;
    return isMirrored ? frame.right - own.right : own.left - frame.left;
  }

  List<double> places(WidgetTester tester, [int count = 6]) => [
    for (final name in names.take(count)) from(tester, button(name)),
  ];

  /// Whether the Button is in the frame as a whole, with its focus line, which reaches 4 out of it.
  void expectWhole(WidgetTester tester, String name) {
    final frame = tester.getRect(inputGroup);
    final own = tester.getRect(button(name));
    expect(own.left - 4, greaterThanOrEqualTo(frame.left), reason: name);
    expect(own.right + 4, lessThanOrEqualTo(frame.right), reason: name);
  }

  /// Tab, or Shift and Tab, until this Button has the focus.
  Future<void> tabTo(
    WidgetTester tester,
    String name, {
    bool isBack = false,
  }) async {
    if (isBack) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    for (var step = 0; step < 9; step++) {
      await tab(tester);
      if (ringOf(button(name)) != null) break;
    }
    if (isBack) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    expect(ringOf(button(name)), isNotNull);
  }

  Future<void> focusInput(WidgetTester tester) async {
    tester
        .widget<EditableText>(find.byType(EditableText))
        .focusNode
        .requestFocus();
    await tester.pump();
    expect(hasFocus(tester), isTrue);
    await tester.pump();
  }

  for (final direction in TextDirection.values) {
    void testBoth(String name, WidgetTesterCallback body) =>
        testWidgets('$name, ${direction.name}', body);

    // Where each Button stands in a frame 120 wide, and how far the row has moved while each of them has the
    // focus, on the way there, on the way back from the last one, and while the Input has it. Worked
    // out by hand: a Button is 40 wide, the gaps are 4, the padding at an end with Buttons 4 and else 16, the
    // gap to the Input 8, and the Input is 1, as wide as its caret.
    for (final (start, rest, there, back, input) in [
      (
        0,
        [25.0, 69.0, 113.0, 157.0, 201.0, 245.0],
        [0.0, 0.0, 37.0, 81.0, 125.0, 169.0],
        [21.0, 65.0, 109.0, 153.0, 169.0],
        0.0,
      ),
      (
        6,
        [4.0, 48.0, 92.0, 136.0, 180.0, 224.0],
        [0.0, 0.0, 16.0, 60.0, 104.0, 148.0],
        [0.0, 44.0, 88.0, 132.0, 148.0],
        161.0,
      ),
      (
        3,
        [4.0, 48.0, 92.0, 149.0, 193.0, 237.0],
        [0.0, 0.0, 16.0, 73.0, 117.0, 161.0],
        [0.0, 29.0, 29.0, 145.0, 161.0],
        29.0,
      ),
    ]) {
      testBoth('with $start of six at the start the row goes as far as is '
          'needed with Tab, and back', (tester) async {
        final outside = FocusNode();
        addTearDown(outside.dispose);
        await tester.pumpWidget(
          show(
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                six(start: start),
                PmButton(label: 'Outside', focusNode: outside),
              ],
            ),
            width: 120,
            direction: direction,
          ),
        );
        void expectMoved(double by, String why) => expect(places(tester), [
          for (final place in rest) place - by,
        ], reason: why);

        expectMoved(0, 'at rest');
        for (final (index, name) in names.indexed) {
          await tabTo(tester, name);
          expectMoved(there[index], name);
          expectWhole(tester, name);
          // It is at its place at once.
          await tester.pumpAndSettle();
          expectMoved(there[index], name);
        }
        for (final (index, name) in names.indexed.toList().reversed.skip(1)) {
          await tabTo(tester, name, isBack: true);
          expectMoved(back[index], 'back at $name');
          expectWhole(tester, name);
        }
        await focusInput(tester);
        expectMoved(input, 'the Input');
        for (final name in ['b5', 'b3']) {
          await tabTo(tester, name);
          expect(places(tester).first, isNot(rest.first));
          outside.requestFocus();
          await tester.pump();
          expectMoved(0, 'out of the group');
        }
      });
    }

    testBoth('a press comes to the Button that one sees there, and to none '
        'outside of the frame', (tester) async {
      for (final width in [60.0, 120.0, 160.0, 208.0]) {
        for (final at in [null, ...names]) {
          await tester.pumpWidget(const SizedBox());
          await tester.pumpWidget(
            show(six(start: 3), width: width, direction: direction),
          );
          if (at != null) await tabTo(tester, at);
          final frame = tester.getRect(inputGroup);
          final all = {
            for (final name in names) name: tester.getRect(button(name)),
          };
          final edges = [
            for (final place in all.values) ...[place.left, place.right],
          ];
          for (var x = frame.left - 60.5; x < frame.right + 60; x++) {
            final point = Offset(x, frame.center.dy);
            final path = tester.hitTestOnBinding(point).path.toList();
            for (final MapEntry(key: name, value: place) in all.entries) {
              final own = tester.renderObject(
                find.descendant(
                  of: button(name),
                  matching: find.byType(PressArea),
                ),
              );
              final isHit = path.any((entry) => entry.target == own);
              final reason = '$name at $point, $width wide, the focus on $at';
              if (!frame.contains(point)) {
                expect(isHit, isFalse, reason: reason);
              } else if (edges.every((edge) => (x - edge).abs() > 5)) {
                // Between two of them, the nearest one gets it.
                expect(isHit, place.contains(point), reason: reason);
              }
            }
          }
          for (final corner in [
            frame.topLeft + const Offset(2, 2),
            frame.topRight + const Offset(-2, 2),
          ]) {
            await tester.tapAt(corner);
            expect(told, isEmpty, reason: '$corner, $width wide, $at');
          }
        }
      }
    });

    testBoth('Tab and a screen reader go as one sees it, and miss nothing', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      for (final start in [0, 3, 6]) {
        for (final width in [60.0, 120.0, 208.0]) {
          await tester.pumpWidget(const SizedBox());
          await tester.pumpWidget(
            show(
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  six(start: start),
                  const PmButton(label: 'Outside'),
                ],
              ),
              width: width,
              direction: direction,
            ),
          );
          final order = [...names]..insert(start, 'Daily limit');
          final why = '$start at the start, $width wide';
          expect(
            [
              for (final node
                  in allAnnounced(tester)
                      .firstWhere((node) => node.scrollExtentMax != null)
                      .debugListChildrenInOrder(
                        DebugSemanticsDumpOrder.traversalOrder,
                      ))
                node.getSemanticsData().label,
            ],
            order,
            reason: why,
          );
          final seen = <String?>[];
          for (var step = 0; step < 8; step++) {
            await tab(tester);
            seen.add(focusedNow());
          }
          expect(seen, [...order, 'Outside'], reason: why);
        }
      }
      semantics.dispose();
    });

    testBoth('Tab goes through the whole group before what stands beside it, '
        'and back', (tester) async {
      // What Tab comes to, twice around.
      Future<void> expectOrder(
        List<String> order,
        String why, {
        required bool isBack,
      }) async {
        if (isBack) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
        final seen = <String?>[];
        for (var step = 0; step < order.length * 2; step++) {
          await tab(tester);
          seen.add(focusedNow());
        }
        if (isBack) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
        final once = isBack ? order.reversed.toList() : order;
        expect(seen, [...once, ...once], reason: '$why, back: $isBack');
      }

      for (final start in [0, 3, 6]) {
        for (final width in [60.0, 120.0, 208.0, 400.0]) {
          final own = [...names]..insert(start, 'Daily limit');
          final others = ['c0', 'c1', 'c2', 'c3', 'c4', 'Other limit'];
          for (final (row, order) in [
            (
              [
                const PmButton(label: 'Before'),
                SizedBox(
                  width: width,
                  child: six(start: start),
                ),
                const PmButton(label: 'After'),
              ],
              ['Before', ...own, 'After'],
            ),
            // Two groups that both move.
            (
              [
                SizedBox(
                  width: width,
                  child: six(start: start),
                ),
                SizedBox(
                  width: 120,
                  child: PmInputGroup(
                    input: const PmInput(label: 'Other limit', value: '1'),
                    startButtons: [
                      for (final name in others.take(5)) small(name),
                    ],
                  ),
                ),
              ],
              [...own, ...others],
            ),
          ]) {
            for (final isBack in [false, true]) {
              await tester.pumpWidget(const SizedBox());
              await tester.pumpWidget(
                show(Row(children: row), width: 800, direction: direction),
              );
              await expectOrder(
                order,
                '$start at the start, $width wide',
                isBack: isBack,
              );
            }
          }
        }
      }
    });

    testBoth('the page still takes the requests for focus from the group', (
      tester,
    ) async {
      final requested = <FocusNode>[];
      final policy = ValueNotifier(OrderedTraversalPolicy());
      addTearDown(policy.dispose);
      await tester.pumpWidget(
        show(
          ValueListenableBuilder(
            valueListenable: policy,
            builder: (_, order, child) =>
                FocusTraversalGroup(policy: order, child: child!),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const FocusTraversalOrder(
                  order: NumericFocusOrder(2),
                  child: PmButton(label: 'After'),
                ),
                FocusTraversalOrder(
                  order: const NumericFocusOrder(1),
                  child: six(),
                ),
              ],
            ),
          ),
          direction: direction,
        ),
      );
      await tab(tester);
      expect(focusedNow(), 'Daily limit');
      // The page changes how it asks, without building the group again.
      policy.value = OrderedTraversalPolicy(
        requestFocusCallback:
            (node, {alignment, alignmentPolicy, curve, duration}) {
              requested.add(node);
              node.requestFocus();
            },
      );
      await tester.pump();
      for (final name in [...names, 'After']) {
        requested.clear();
        await tab(tester);
        expect(focusedNow(), name);
        expect(requested, [primaryFocus], reason: name);
      }
    });

    testBoth('the opposite arrow goes back the way it came, also from '
        'outside the group', (tester) async {
      final (on, back) = direction == TextDirection.ltr
          ? (LogicalKeyboardKey.arrowRight, LogicalKeyboardKey.arrowLeft)
          : (LogicalKeyboardKey.arrowLeft, LogicalKeyboardKey.arrowRight);
      for (final policy in [
        ReadingOrderTraversalPolicy(),
        OrderedTraversalPolicy(),
      ]) {
        await tester.pumpWidget(const SizedBox());
        await tester.pumpWidget(
          show(
            FocusTraversalGroup(
              policy: policy,
              child: Row(
                children: [
                  SizedBox(width: 120, child: six()),
                  const SizedBox(width: 200, child: PmButton(label: 'After')),
                  const PmButton(label: 'Later'),
                ],
              ),
            ),
            width: 640,
            direction: direction,
          ),
        );
        await tabTo(tester, 'b0');
        for (final (key, stops) in [
          (on, [...names.skip(1), 'After', 'Later']),
          (back, ['After', ...names.reversed]),
        ]) {
          for (final name in stops) {
            await tester.sendKeyEvent(key);
            await tester.pumpAndSettle();
            expect(focusedNow(), name, reason: '$key with $policy');
            if (names.contains(name)) expectWhole(tester, name);
          }
        }
      }
    });

    testBoth('Tab goes on in the group from a panel of one of its Buttons', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(
          Row(
            children: [
              SizedBox(
                width: 120,
                child: PmInputGroup(
                  input: limit,
                  endButtons: [
                    small('b0'),
                    small('b1'),
                    small('b2'),
                    const Setting(name: 'More'),
                    small('b4'),
                  ],
                ),
              ),
              const PmButton(label: 'After'),
            ],
          ),
          width: 540,
          direction: direction,
        ),
      );
      await tabTo(tester, 'More');
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final seen = [focusedNow()];
      for (var step = 0; step < 4; step++) {
        await tab(tester);
        await tester.pumpAndSettle();
        seen.add(focusedNow());
      }
      expect(seen, ['Reset', 'Apply', 'b4', 'After', 'Daily limit']);
    });

    testBoth('draws nothing outside of the frame', (tester) async {
      await tester.pumpWidget(
        show(six(start: 3), width: 120, direction: direction),
      );
      await tabTo(tester, 'b3');
      await tester.pumpAndSettle();
      // Now it is cut off at both ends.
      expect(places(tester).first, lessThan(-40));
      expect(places(tester).last, greaterThan(120));
      final frame = tester.getRect(inputGroup);
      final shown = await shownBy(tester);
      for (final beside in [
        Rect.fromLTRB(0, frame.top, frame.left, frame.bottom),
        Rect.fromLTRB(frame.right, frame.top, 800, frame.bottom),
      ]) {
        expect(shown.within(beside), {light.background});
      }
      for (final corner in [
        frame.topLeft,
        frame.topRight,
        frame.bottomLeft,
        frame.bottomRight,
      ]) {
        expect(
          shown.at(corner + (frame.center - corner) / 12),
          light.background,
        );
      }
    });
  }

  testWidgets('a group that has room moves nothing and says nothing more', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    // Exactly the room of the paddings, the gaps, the Buttons and the caret, and more.
    for (final width in [289.0, 290.0, 400.0]) {
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(show(six(), width: width));
      final rest = places(tester);
      expect(rest.last, width - 44);
      for (var step = 0; step < 7; step++) {
        await tab(tester);
        expect(places(tester), rest, reason: '$width, step $step');
      }
      for (final node in allAnnounced(tester)) {
        final data = node.getSemanticsData();
        for (final action in [
          SemanticsAction.scrollLeft,
          SemanticsAction.scrollRight,
          SemanticsAction.didGainAccessibilityFocus,
          SemanticsAction.didLoseAccessibilityFocus,
        ]) {
          expect(data.hasAction(action), isFalse);
        }
        expect(data.flagsCollection.isHidden, isFalse);
      }
    }
    semantics.dispose();
  });

  testWidgets('one px too little is made up for', (tester) async {
    await tester.pumpWidget(show(six(), width: 288));
    final rest = places(tester);
    expect(rest.last, 245);
    await tabTo(tester, 'b5');
    expect(places(tester).last, 244);
    expectWhole(tester, 'b5');
  });

  testWidgets('Buttons with a text at 200% come into sight too', (
    tester,
  ) async {
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    for (final direction in TextDirection.values) {
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            startIcon: icon,
            endIcon: icon,
            endButtons: [
              for (final name in names.take(3))
                PmButton(
                  label: name,
                  accessibleName: name,
                  icon: icon,
                  size: PmButtonSize.sm,
                  onPress: () => told.add(name),
                ),
            ],
          ),
          width: 220,
          direction: direction,
        ),
      );
      final rest = places(tester, 3);
      expect(rest.last, greaterThan(220 - 44));
      for (final name in names.take(3)) {
        await tabTo(tester, name);
        expectWhole(tester, name);
      }
      FocusManager.instance.primaryFocus!.unfocus();
      await tester.pump();
      expect(places(tester, 3), rest);
    }
  });

  testWidgets('a Button wider than the frame shows its start', (tester) async {
    await tester.pumpWidget(show(six(), width: 36));
    await tabTo(tester, 'b2');
    expect(places(tester)[2], 0);
  });

  testWidgets('stays in sight while the group gets narrower and wider', (
    tester,
  ) async {
    Widget at(double width) => show(six(), width: width);
    await tester.pumpWidget(at(500));
    await tabTo(tester, 'b4');
    for (final width in [400.0, 230.0, 120.0, 60.0, 160.0, 208.0]) {
      await tester.pumpWidget(at(width));
      // In the very frame of the change.
      expectWhole(tester, 'b4');
    }
    // There is never free room behind the last one.
    expect(places(tester).last + 44, greaterThanOrEqualTo(208));
    await tester.pumpWidget(at(500));
    expect(places(tester).last, 500 - 44);
  });

  group('when the Button with the focus', () {
    Widget at({int count = 6, Set<String> disabled = const {}}) =>
        show(six(count: count, disabled: disabled), width: 120);

    for (final (what, change) in [
      ('goes', () => at(count: 5)),
      ('is disabled', () => at(disabled: {'b5'})),
      (
        'is disabled with the Input',
        () => show(
          six(
            input: const PmInput(
              label: 'Daily limit',
              value: '25',
              disabled: true,
            ),
          ),
          width: 120,
        ),
      ),
    ]) {
      testWidgets('$what the row goes back', (tester) async {
        await tester.pumpWidget(at());
        last.requestFocus();
        await tester.pump();
        expect(places(tester).last, 76);
        await tester.pumpWidget(change());
        await tester.pumpAndSettle();
        expect(places(tester, 5), [25, 69, 113, 157, 201]);
      });
    }

    testWidgets('goes, the one that Flutter gives it to is in sight', (
      tester,
    ) async {
      await tester.pumpWidget(at());
      await tabTo(tester, 'b5');
      await tester.pumpWidget(at(count: 5));
      await tester.pumpAndSettle();
      expect(ringOf(button('b4')), isNotNull);
      expectWhole(tester, 'b4');
    });
  });

  group('a press on a Button of which only a piece can be seen', () {
    for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
      for (final inList in [false, true]) {
        /// In a list, the tap is decided only when the finger lifts.
        Future<void> start(
          WidgetTester tester, {
          int start = 0,
          double width = 120,
        }) {
          final row = six(start: start);
          return tester.pumpWidget(
            show(
              inList ? SingleChildScrollView(child: row) : row,
              width: width,
            ),
          );
        }

        /// Holds the finger on [name], [at] px from the left edge of the frame.
        Future<TestGesture> hold(
          WidgetTester tester,
          String name, {
          required double at,
        }) async {
          final before = tester.getRect(button(name));
          final point = tester.getRect(inputGroup).centerLeft + Offset(at, 0);
          expect(before.contains(point), isTrue);
          final finger = await tester.startGesture(point, kind: kind);
          for (var frame = 0; frame < 20; frame++) {
            await tester.pump(ms16);
            expect(tester.getRect(button(name)), before);
          }
          return finger;
        }

        final where = '${kind.name}${inList ? ', in a list' : ''}';

        testWidgets('counts three times at one place, and leaves the row where '
            'it is: $where', (tester) async {
          await start(tester);
          final rest = places(tester);
          for (var press = 1; press <= 3; press++) {
            final finger = await hold(tester, 'b2', at: 116);
            await finger.up();
            await tester.pumpAndSettle();
            expect(told, List.filled(press, 'b2'));
            expect(places(tester), rest);
          }
          // A key shows the next one whole, and this one when it comes back.
          await tabTo(tester, 'b3');
          expectWhole(tester, 'b3');
          await tabTo(tester, 'b0', isBack: true);
          await tabTo(tester, 'b2');
          expectWhole(tester, 'b2');
          // One that hangs over the other edge.
          final moved = places(tester);
          expect(moved[0], -12);
          final finger = await hold(tester, 'b0', at: 10);
          await finger.up();
          await tester.pumpAndSettle();
          expect(told.last, 'b0');
          expect(places(tester), moved);
        });

        testWidgets('shows it whole once the group has another width: '
            '$where', (tester) async {
          await start(tester);
          final finger = await hold(tester, 'b2', at: 116);
          await finger.up();
          await tester.pumpAndSettle();
          await start(tester, width: 118);
          expectWhole(tester, 'b2');
        });

        testWidgets('that takes the focus from the Input: $where', (
          tester,
        ) async {
          await start(tester, start: 6);
          await focusInput(tester);
          final moved = places(tester);
          expect(moved[3], -25);
          final finger = await hold(tester, 'b3', at: 8);
          await finger.up();
          await tester.pumpAndSettle();
          expect(told, ['b3']);
          expect(hasFocus(tester), isFalse);
          expect(places(tester), moved);
        });

        testWidgets('that gives the focus to another one shows that: $where', (
          tester,
        ) async {
          await tester.pumpWidget(
            show(
              PmInputGroup(
                input: limit,
                endButtons: [
                  for (final name in names)
                    name == 'b2'
                        ? PmButton(
                            label: name,
                            icon: icon,
                            size: PmButtonSize.iconSm,
                            onPress: last.requestFocus,
                          )
                        : small(name),
                ],
              ),
              width: 120,
            ),
          );
          final finger = await hold(tester, 'b2', at: 116);
          await finger.up();
          await tester.pumpAndSettle();
          expect(last.hasFocus, isTrue);
          expectWhole(tester, 'b5');
        });

        testWidgets('and one on the free room, which shows the Input: $where', (
          tester,
        ) async {
          await start(tester, start: 3);
          await tabTo(tester, 'b3');
          final moved = places(tester);
          final free = tester.getRect(inputGroup).centerLeft;
          final finger = await tester.startGesture(
            // Between b2 and the Input.
            free + Offset(moved[2] + 50.5, 0),
            kind: kind,
          );
          await tester.pump(ms160);
          expect(places(tester), moved);
          await finger.up();
          await tester.pumpAndSettle();
          expect(hasFocus(tester), isTrue);
          expect(places(tester)[3], 149 - 29);
        });

        testWidgets('that ends elsewhere does nothing: $where', (tester) async {
          await start(tester, start: 6);
          await focusInput(tester);
          final moved = places(tester);
          expect(moved[4], 19);
          final finger = await hold(tester, 'b4', at: 40);
          await finger.moveTo(const Offset(5, 5));
          await tester.pump();
          await finger.up();
          await tester.pumpAndSettle();
          expect(told, isEmpty);
          expect(hasFocus(tester), isTrue);
          expect(places(tester), moved);
        });

        testWidgets('counts although the focus leaves the group meanwhile, and '
            'the row follows after it: $where', (tester) async {
          for (final isPress in [true, false]) {
            told.clear();
            await tester.pumpWidget(const SizedBox());
            await start(tester, start: 6);
            final rest = places(tester);
            await focusInput(tester);
            final moved = places(tester);
            final finger = await hold(tester, 'b4', at: 40);
            FocusManager.instance.primaryFocus!.unfocus();
            await tester.pump();
            await tester.pump();
            expect(hasFocus(tester), isFalse);
            expect(places(tester), moved);
            if (!isPress) await finger.moveTo(const Offset(5, 5));
            await finger.up();
            await tester.pump();
            expect(told, isPress ? ['b4'] : isEmpty);
            expect(places(tester), isPress ? moved : rest);
            await tester.pumpAndSettle();
          }
        });
      }
    }
  });

  group('a press that is over is no reason to leave the row where it is', () {
    for (final kind in [
      PointerDeviceKind.touch,
      PointerDeviceKind.mouse,
      PointerDeviceKind.stylus,
    ]) {
      for (final direction in TextDirection.values) {
        for (final (start, name) in [(0, 'b5'), (6, 'b5'), (3, 'b3')]) {
          for (final (end, isPress) in [
            ('counts', true),
            ('is cancelled', false),
            ('ends elsewhere', false),
          ]) {
            testWidgets('one on $name with $start at the start, in a row that '
                'has room, that $end: ${kind.name}, ${direction.name}', (
              tester,
            ) async {
              final other = FocusNode();
              addTearDown(other.dispose);
              Widget at(double width) => show(
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    six(start: start),
                    PmButton(label: 'Other', focusNode: other),
                  ],
                ),
                width: width,
                direction: direction,
              );
              await tester.pumpWidget(at(400));
              final finger = await tester.startGesture(
                tester.getCenter(button(name)),
                kind: kind,
              );
              await tester.pump(ms160);
              if (end == 'ends elsewhere') {
                await finger.moveTo(const Offset(5, 5));
              }
              end == 'is cancelled' ? await finger.cancel() : await finger.up();
              await tester.pumpAndSettle();
              expect(told, isPress ? [name] : isEmpty);
              other.requestFocus();
              await tester.pumpAndSettle();
              await tester.pumpWidget(at(120));
              await tabTo(tester, name);
              expectWhole(tester, name);
              await tester.pumpAndSettle();
              expectWhole(tester, name);
            });
          }
        }
      }
    }

    testWidgets('one on the Input, in a row that has room', (tester) async {
      Widget at(double width) => show(six(start: 6), width: width);
      await tester.pumpWidget(at(400));
      await tester.tap(find.byType(PmInput));
      await tester.pumpAndSettle();
      expect(hasFocus(tester), isTrue);
      await tester.pumpWidget(at(120));
      expect(from(tester, find.byType(EditableText)), inInclusiveRange(0, 119));
      await tabTo(tester, 'b5', isBack: true);
      expectWhole(tester, 'b5');
    });

    testWidgets('while it is held, for a focus that the application moves', (
      tester,
    ) async {
      final own = FocusNode();
      addTearDown(own.dispose);
      await tester.pumpWidget(
        show(
          PmInputGroup(
            input: limit,
            endButtons: [
              for (final name in names)
                name == 'b2'
                    ? PmButton(
                        label: name,
                        focusNode: own,
                        icon: icon,
                        size: PmButtonSize.iconSm,
                        onPress: () => told.add(name),
                      )
                    : small(name),
            ],
          ),
          width: 120,
        ),
      );
      final finger = await tester.startGesture(
        tester.getRect(inputGroup).centerLeft + const Offset(116, 0),
      );
      for (final isMoved in [false, true]) {
        await tester.pump(ms160);
        if (isMoved) await finger.moveBy(const Offset(1, 0));
        // In the turn in which the Button looks where the finger is.
        tester.binding.addPostFrameCallback((_) => own.requestFocus());
        await tester.pump(ms16);
        expect(focusedNow(), 'b2');
        expect(from(tester, button('b2')), 113, reason: 'held');
        if (!isMoved) {
          own.unfocus();
          await tester.pump();
        }
      }
      await finger.moveTo(const Offset(5, 5));
      await finger.up();
      await tester.pump();
      expect(told, isEmpty);
      expectWhole(tester, 'b2');
    });
  });

  group('of two fingers', () {
    for (final (what, second) in [
      ('another Button', 'b0'),
      ('the same Button', 'b2'),
      ('the Input', 'Daily limit'),
    ]) {
      for (final (how, isCancelled) in [
        ('is cancelled', true),
        ('lets go', false),
      ]) {
        for (final inList in [false, true]) {
          testWidgets('the one on $what $how, and the first one presses its '
              'Button, which stays where it is'
              '${inList ? ', in a list' : ''}', (tester) async {
            final row = six();
            await tester.pumpWidget(
              show(
                inList ? SingleChildScrollView(child: row) : row,
                width: 120,
              ),
            );
            final frame = tester.getRect(inputGroup);
            final cut = frame.centerLeft + const Offset(116, 0);
            final place = second == 'Daily limit'
                ? frame.centerLeft + const Offset(8, 0)
                : tester.getRect(button(second)).centerLeft +
                      const Offset(4, 0);
            final first = await tester.startGesture(cut);
            await tester.pump(ms160);
            final other = await tester.startGesture(place);
            await tester.pump(ms160);
            isCancelled ? await other.cancel() : await other.up();
            await tester.pump(ms160);
            expect(from(tester, button('b2')), 113);
            told.clear();
            await first.up();
            await tester.pumpAndSettle();
            expect(told, ['b2']);
            expect(focusedNow(), 'b2');
            expect(from(tester, button('b2')), 113);
            // So another tap at the same place comes to the same one.
            await tester.tapAt(cut);
            await tester.pumpAndSettle();
            expect(told, ['b2', 'b2']);
            expect(from(tester, button('b2')), 113);
          });
        }
      }
    }

    testWidgets('a mouse held at the very same point does not take the '
        'press of a finger for its own', (tester) async {
      await tester.pumpWidget(show(six(), width: 120));
      final cut = tester.getRect(inputGroup).centerLeft + const Offset(116, 0);
      final finger = await tester.startGesture(cut);
      await tester.pump();
      final mouse = await tester.startGesture(
        cut,
        kind: PointerDeviceKind.mouse,
      );
      await tester.pump();
      await finger.up();
      await tester.pump();
      expect(told, ['b2']);
      expect(focusedNow(), 'b2');
      expect(from(tester, button('b2')), 113);
      await mouse.cancel();
      await tester.pumpAndSettle();
      expect(told, ['b2']);
      expect(from(tester, button('b2')), 113);
    });

    testWidgets('the first one is cancelled, and the second one presses its '
        'Button, which stays where it is', (tester) async {
      await tester.pumpWidget(show(six(), width: 120));
      final frame = tester.getRect(inputGroup);
      final first = await tester.startGesture(tester.getCenter(button('b0')));
      final other = await tester.startGesture(
        frame.centerLeft + const Offset(116, 0),
      );
      await tester.pump(ms160);
      await first.cancel();
      await tester.pump(ms160);
      await other.up();
      await tester.pumpAndSettle();
      expect(told, ['b2']);
      expect(from(tester, button('b2')), 113);
    });
  });

  testWidgets('a press that Flutter tells only later leaves the row where it '
      'is too', (tester) async {
    await tester.pumpWidget(
      show(
        // It waits for a second tap before it lets the first one go to the Button.
        GestureDetector(onDoubleTap: () {}, child: six()),
        width: 120,
      ),
    );
    final cut = tester.getRect(inputGroup).centerLeft + const Offset(116, 0);
    await tester.tapAt(cut);
    await tester.pump();
    expect(told, isEmpty);
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(told, ['b2']);
    expect(focusedNow(), 'b2');
    expect(from(tester, button('b2')), 113);
  });

  group('a screen reader', () {
    SemanticsNode nodeOf(WidgetTester tester, String name) =>
        allAnnounced(tester).firstWhere(
          (node) => node.getSemanticsData().label == name,
          orElse: () => throw TestFailure('"$name" is not announced'),
        );

    Future<void> act(
      WidgetTester tester,
      SemanticsNode node,
      SemanticsAction action,
    ) async {
      node.owner!.performAction(node.id, action);
      await tester.pump();
    }

    SemanticsNode scroller(WidgetTester tester) =>
        allAnnounced(tester).firstWhere(
          (node) => node.getSemanticsData().scrollExtentMax != null,
          orElse: () => throw TestFailure('nothing scrolls'),
        );

    for (final direction in TextDirection.values) {
      testWidgets('brings a Button into sight that is not, ${direction.name}', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(show(six(), width: 120, direction: direction));
        final rest = places(tester);
        bool isHidden(String name) =>
            nodeOf(tester, name).getSemanticsData().flagsCollection.isHidden;
        expect(
          [for (final name in names) isHidden(name)],
          [
            false, false, false, true, true, true, //
          ],
        );
        await act(tester, nodeOf(tester, 'b4'), SemanticsAction.showOnScreen);
        expectWhole(tester, 'b4');
        expect(isHidden('b4'), isFalse);
        expect(isHidden('b0'), isTrue);
        expect(ringOf(button('b4')), isNull);
        expect(hasFocus(tester), isFalse);

        // It goes on to the next one, and back over the first ones.
        await act(
          tester,
          nodeOf(tester, 'b4'),
          SemanticsAction.didGainAccessibilityFocus,
        );
        for (final (last, next) in [('b4', 'b5'), ('b5', 'b4'), ('b4', 'b3')]) {
          final (one, other) = (nodeOf(tester, last), nodeOf(tester, next));
          one.owner!.performAction(
            one.id,
            SemanticsAction.didLoseAccessibilityFocus,
          );
          await act(tester, other, SemanticsAction.didGainAccessibilityFocus);
          expectWhole(tester, next);
          await tester.pump();
          expectWhole(tester, next);
        }
        await act(tester, nodeOf(tester, 'b3'), SemanticsAction.tap);
        expect(told, ['b3']);
        expectWhole(tester, 'b3');

        // It leaves the group, but the Button has kept the focus.
        final at = nodeOf(tester, 'b3');
        await act(tester, at, SemanticsAction.didLoseAccessibilityFocus);
        await tester.pump();
        expectWhole(tester, 'b3');
        FocusManager.instance.primaryFocus!.unfocus();
        await tester.pump();
        await tester.pump();
        expect(places(tester), rest);
        semantics.dispose();
      });

      testWidgets('scrolls the row, for one that passes by what is hidden, '
          '${direction.name}', (tester) async {
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          show(six(start: 3), width: 120, direction: direction),
        );
        final rest = places(tester);
        final (further, back) = switch (direction) {
          TextDirection.ltr => (
            SemanticsAction.scrollLeft,
            SemanticsAction.scrollRight,
          ),
          TextDirection.rtl => (
            SemanticsAction.scrollRight,
            SemanticsAction.scrollLeft,
          ),
        };
        bool can(SemanticsAction action) =>
            scroller(tester).getSemanticsData().hasAction(action);
        expect([can(further), can(back)], [isTrue, isFalse]);
        final seen = <double>[];
        while (can(further)) {
          await act(tester, scroller(tester), further);
          seen.add(rest.first - places(tester).first);
          expect(scroller(tester).getSemanticsData().scrollPosition, seen.last);
          expect(seen.length, lessThan(9));
        }
        expect(seen, [16, 29, 73, 117, 161]);
        expect(scroller(tester).getSemanticsData().scrollExtentMax, 161);
        expect(can(back), isTrue);
        for (var at = seen.last; can(back);) {
          await act(tester, scroller(tester), back);
          final now = rest.first - places(tester).first;
          expect(now, lessThan(at), reason: 'each step goes back');
          at = now;
        }
        expect(places(tester), rest);
        semantics.dispose();
      });
    }

    // Android makes a list of a node with this flag alone, and TalkBack scrolls nothing else by itself.
    testWidgets('is told to scroll by itself where the row is cut, and where '
        'it fits nothing scrolls', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(show(six(), width: 120));
      final flags = scroller(tester).getSemanticsData().flagsCollection;
      expect(flags.hasImplicitScrolling, isTrue);
      await tester.pumpWidget(show(six(), width: 600));
      for (final node in allAnnounced(tester)) {
        final data = node.getSemanticsData();
        expect(data.scrollExtentMax, isNull);
        expect(data.flagsCollection.hasImplicitScrolling, isFalse);
      }
      semantics.dispose();
    });

    testWidgets('finds the Input too, and gives it the focus', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(show(six(start: 6), width: 120));
      final data = nodeOf(tester, 'Daily limit').getSemanticsData();
      expect(data.value, '25');
      expect(data.flagsCollection.isTextField, isTrue);
      expect(data.flagsCollection.isHidden, isTrue);
      await act(
        tester,
        nodeOf(tester, 'Daily limit'),
        SemanticsAction.showOnScreen,
      );
      await act(tester, nodeOf(tester, 'Daily limit'), SemanticsAction.tap);
      await tester.pump();
      expect(hasFocus(tester), isTrue);
      expect(places(tester).last, 224 - 161);
      semantics.dispose();
    });

    testWidgets('leaves the row as it was when it goes on past the group', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(show(six(), width: 120));
      final rest = places(tester);
      await act(tester, nodeOf(tester, 'b5'), SemanticsAction.showOnScreen);
      await act(
        tester,
        nodeOf(tester, 'b5'),
        SemanticsAction.didGainAccessibilityFocus,
      );
      expectWhole(tester, 'b5');
      await act(
        tester,
        nodeOf(tester, 'b5'),
        SemanticsAction.didLoseAccessibilityFocus,
      );
      await tester.pumpAndSettle();
      expect(places(tester), rest);
      semantics.dispose();
    });
  });

  group('in a list of the application', () {
    testWidgets('a Button is found by `Scrollable.ensureVisible` and by '
        '`showOnScreen`', (tester) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await tester.pumpWidget(
        show(
          SizedBox(
            height: 300,
            child: SingleChildScrollView(
              controller: scroll,
              child: Column(
                children: [
                  const SizedBox(height: 1000),
                  six(),
                  const SizedBox(height: 1000),
                ],
              ),
            ),
          ),
          width: 120,
        ),
      );
      final list = tester.getRect(find.byType(SingleChildScrollView).first);
      final last = tester.element(button('b5'));
      Scrollable.ensureVisible(last);
      await tester.pump();
      expect(tester.getRect(button('b5')).top, list.top);
      expect(scroll.offset, 1004);

      scroll.jumpTo(0);
      await tester.pump();
      last.findRenderObject()!.showOnScreen();
      await tester.pump();
      expect(tester.getRect(button('b5')).bottom, list.bottom);
      expectWhole(tester, 'b5');
    });

    testWidgets('Tab goes far in a list that scrolls sideways', (tester) async {
      await tester.pumpWidget(
        show(
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                SizedBox(width: 120, child: six(disabled: {...names.take(5)})),
                const SizedBox(width: 1000),
              ],
            ),
          ),
          width: 130,
        ),
      );
      final list = tester.getRect(find.byType(SingleChildScrollView).first);
      await tabTo(tester, 'b5');
      expectWhole(tester, 'b5');
      final own = tester.getRect(button('b5'));
      expect(own.left, greaterThanOrEqualTo(list.left));
      expect(own.right, lessThanOrEqualTo(list.right));
    });

    testWidgets('Tab brings it into a list that scrolls sideways', (
      tester,
    ) async {
      await tester.pumpWidget(
        show(
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    SizedBox(width: 120, child: six()),
                    const SizedBox(width: 1000),
                  ],
                ),
              ),
              const PmButton(label: 'Outside'),
            ],
          ),
          width: 130,
        ),
      );
      final list = tester.getRect(find.byType(SingleChildScrollView).first);
      await tabTo(tester, 'Outside');
      for (final name in names.reversed) {
        await tabTo(tester, name, isBack: true);
        expectWhole(tester, name);
        final own = tester.getRect(button(name));
        expect(own.left, greaterThanOrEqualTo(list.left), reason: name);
        expect(own.right, lessThanOrEqualTo(list.right), reason: name);
      }
    });
  });

  group('a list around it shows the Button with its focus line, and no more '
      'than the frame of the group,', () {
    late ScrollController scroll;
    setUp(() {
      scroll = ScrollController();
      addTearDown(scroll.dispose);
    });

    /// The group in a list that is as wide as [room], with something before it and behind it.
    Widget inList({
      required double room,
      double width = 120,
      double before = 0,
      int start = 0,
      Set<String> disabled = const {},
      TextDirection direction = TextDirection.ltr,
    }) => show(
      Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SingleChildScrollView(
            controller: scroll,
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                SizedBox(width: before),
                SizedBox(
                  width: width,
                  child: six(start: start, disabled: disabled),
                ),
                const SizedBox(width: 900),
              ],
            ),
          ),
          const PmButton(label: 'Outside'),
        ],
      ),
      width: room,
      direction: direction,
    );

    Rect list(WidgetTester tester) =>
        tester.getRect(find.byType(SingleChildScrollView).first);

    /// [line] is how far the focus line reaches out of the Button.
    void expectInList(WidgetTester tester, String name, {double line = 4}) {
      final own = tester.getRect(button(name));
      final Rect(:left, :right) = list(tester);
      expect(own.left - line, greaterThanOrEqualTo(left), reason: name);
      expect(own.right + line, lessThanOrEqualTo(right), reason: name);
      expectWhole(tester, name);
    }

    for (final direction in TextDirection.values) {
      for (final start in [0, 3, 6]) {
        for (final (room, before, line) in [
          (120.0, 0.0, 4.0),
          (120.0, 300.0, 4.0),
          (80.0, 0.0, 4.0),
          // Room for the Button, and none for its line.
          (42.0, 0.0, 0.0),
        ]) {
          testWidgets('$room wide, with $before before the group and $start '
              'Buttons at the start, ${direction.name}', (tester) async {
            for (final disabled in [
              const <String>{},
              {'b1', 'b2', 'b3', 'b4'},
            ]) {
              await tester.pumpWidget(const SizedBox());
              await tester.pumpWidget(
                inList(
                  room: room,
                  before: before,
                  start: start,
                  disabled: disabled,
                  direction: direction,
                ),
              );
              final stops = [
                for (final name in names)
                  if (!disabled.contains(name)) name,
              ];
              for (final name in stops) {
                await tabTo(tester, name);
                expectInList(tester, name, line: line);
              }
              await tabTo(tester, 'Outside');
              for (final name in stops.reversed) {
                await tabTo(tester, name, isBack: true);
                expectInList(tester, name, line: line);
              }
            }
          });
        }
      }
    }

    testWidgets('where the Button is wider than the frame', (tester) async {
      await tester.pumpWidget(inList(room: 36, width: 36, before: 200));
      for (final name in names) {
        await tabTo(tester, name);
        expect(scroll.offset, 200, reason: name);
      }
      await tabTo(tester, 'Outside');
      for (final name in names.reversed) {
        await tabTo(tester, name, isBack: true);
        expect(scroll.offset, 200, reason: 'back at $name');
      }
    });

    testWidgets('in one that scrolls down', (tester) async {
      await tester.pumpWidget(
        show(
          SizedBox(
            height: 60,
            child: SingleChildScrollView(
              controller: scroll,
              child: Column(
                children: [
                  const SizedBox(height: 500),
                  six(),
                  const SizedBox(height: 500),
                  const PmButton(label: 'Outside'),
                ],
              ),
            ),
          ),
          width: 120,
        ),
      );
      void expectFrame(String name) {
        final own = tester.getRect(inputGroup);
        final Rect(:top, :bottom) = list(tester);
        expect(own.top, greaterThanOrEqualTo(top), reason: name);
        expect(own.bottom, lessThanOrEqualTo(bottom), reason: name);
        expectWhole(tester, name);
      }

      await tabTo(tester, 'b0');
      expectFrame('b0');
      await tabTo(tester, 'b4');
      expectFrame('b4');
      await tabTo(tester, 'Outside');
      await tabTo(tester, 'b5', isBack: true);
      expectFrame('b5');
    });

    testWidgets('and one that a held finger has kept out of sight, once it '
        'lets go', (tester) async {
      await tester.pumpWidget(
        inList(room: 120, disabled: {'b1', 'b2', 'b3', 'b4'}),
      );
      final finger = await tester.startGesture(tester.getCenter(button('b0')));
      await tester.pump(ms160);
      await tabTo(tester, 'b0');
      final place = tester.getRect(button('b0'));
      await tab(tester);
      expect(focusedNow(), 'b5');
      expect(from(tester, button('b0')), 25, reason: 'held');
      expect(tester.getRect(button('b0')).left, lessThan(place.left));
      // As far as Flutter goes for the end of b5, at 285.
      expect(scroll.offset, 285 - 120);
      await finger.cancel();
      await tester.pump();
      expectInList(tester, 'b5');
    });

    for (final direction in TextDirection.values) {
      testWidgets('after a finger lets go, even when only the list has to '
          'move, ${direction.name}', (tester) async {
        await tester.pumpWidget(inList(room: 100, direction: direction));
        await tabTo(tester, 'b0');
        final finger = await tester.startGesture(
          tester.getCenter(button('b0')),
        );
        await tester.pump(ms160);
        await tab(tester);
        expect(focusedNow(), 'b1');
        expectWhole(tester, 'b1');
        await finger.cancel();
        await tester.pumpAndSettle();
        expectInList(tester, 'b1');
      });
    }

    testWidgets('and nothing for a press, which moves neither', (tester) async {
      await tester.pumpWidget(inList(room: 100));
      final place = tester.getRect(button('b1'));
      expect(place.right, list(tester).right + 9);
      await tester.tapAt(place.centerLeft + const Offset(4, 0));
      await tester.pumpAndSettle();
      expect(told, ['b1']);
      expect(focusedNow(), 'b1');
      expect(tester.getRect(button('b1')), place);
    });

    testWidgets('and the Input without going past the frame', (tester) async {
      for (final start in [0, 6]) {
        await tester.pumpWidget(const SizedBox());
        await tester.pumpWidget(inList(room: 120, before: 200, start: start));
        scroll.jumpTo(200);
        await tester.pump();
        await focusInput(tester);
        await tester.pumpAndSettle();
        expect(scroll.offset, 200, reason: '$start at the start');
      }
    });
  });

  testWidgets('a trigger stays in sight, with its panel beside it, while the '
      'focus is in the panel', (tester) async {
    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      show(
        PmInputGroup(
          input: limit,
          endButtons: [
            small('b0'),
            small('b1'),
            small('b2'),
            const Setting(name: 'More'),
          ],
        ),
        width: 120,
      ),
    );
    final rest = from(tester, button('More'));
    await tabTo(tester, 'More');
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(ringOf(button('Reset')), isNotNull, reason: 'in the panel');
    final trigger = tester.getRect(button('More'));
    expect(from(tester, button('More')), lessThan(rest));
    final panel = tester.getRect(find.byType(PanelBody));
    expect([panel.left, panel.top], [trigger.left, trigger.bottom + 8]);
    for (final name in ['More panel', 'Reset', 'Apply', 'More']) {
      expect(
        allAnnounced(tester).where(
          (node) =>
              !node.isMergedIntoParent && node.getSemanticsData().label == name,
        ),
        hasLength(1),
        reason: name,
      );
    }
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(tester.state<SettingState>(find.byType(Setting)).open, isFalse);
    expect(tester.getRect(button('More')), trigger);
    expect(ringOf(button('More')), isNotNull);

    // Nor does it move when a finger opens it.
    await tester.tapAt(trigger.center);
    for (var frame = 0; frame < 20; frame++) {
      await tester.pump(ms16);
      expect(tester.getRect(button('More')), trigger);
    }
    expect(find.byType(PanelBody), findsOneWidget);
    semantics.dispose();
  });
}
