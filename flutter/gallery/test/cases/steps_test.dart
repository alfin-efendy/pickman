// The steps of a case, the time between them, the scene around them and the fixtures.

import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/theme/moving.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/use.dart';

import 'contract.dart';
import 'trial.dart';

const Json focus = {'focus': 'control'};
const Json press = {'press': 'control'};

/// Waits for a time and then says so. Nothing moves meanwhile.
Widget waiting(int ms, VoidCallback ranOut, {Widget? child}) => Living(
  (_) => Timer(Duration(milliseconds: ms), ranOut).cancel,
  child: child ?? const SizedBox.shrink(),
);

/// Moves its child up from below the window, in 300 ms.
class Rising extends StatefulWidget {
  const Rising({super.key, required this.child});

  final Widget child;

  @override
  State<Rising> createState() => _RisingState();
}

class _RisingState extends State<Rising> with SingleTickerProviderStateMixin {
  late final _down = MovingValue(this, 900, MovingKind.place)
    ..to(
      0,
      const PmTimed(
        duration: Duration(milliseconds: 300),
        curve: PmCubic(0, 0, 1, 1),
      ),
    );

  @override
  void dispose() {
    _down.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: _down,
    builder: (context, down, child) =>
        Transform.translate(offset: Offset(0, down), child: child),
    child: widget.child,
  );
}

/// Shows what [build] makes of it until that calls `go`, and nothing in its place afterwards.
Widget going(Widget Function(bool isThere, VoidCallback go) build) {
  var isThere = true;
  return StatefulBuilder(
    builder: (context, change) =>
        build(isThere, () => change(() => isThere = false)),
  );
}

void main() {
  group('the step', () {
    testWidgets('focus gives a part the focus, and its line shows', (
      tester,
    ) async {
      expect(
        await run(
          tester,
          (options, emit) => stack(const [Control(part: 'panel'), Control()]),
          steps: [focus],
          expect: {
            'focus': 'control',
            'visible': {'line': true},
          },
        ),
        isEmpty,
      );
    });

    testWidgets('press lets a finger down and up, which shows no focus line', (
      tester,
    ) async {
      final said = <String>[];
      expect(
        await run(
          tester,
          (options, emit) => Control(
            onDown: () => said.add('down'),
            onUp: () => said.add('up'),
            onPress: () => emit('onPress'),
          ),
          steps: [press],
          expect: {
            'events': [
              ['onPress'],
            ],
            'visible': {'line': false},
          },
        ),
        isEmpty,
      );
      expect(said, ['down', 'up']);
    });

    testWidgets('hold lets go after its time', (tester) async {
      final times = <DateTime>[];
      void now() => times.add(tester.binding.clock.now());
      await run(
        tester,
        (options, emit) => Control(onDown: now, onUp: now),
        steps: [
          {
            'hold': {'part': 'control', 'ms': 500},
          },
        ],
      );
      expect(times, hasLength(2));
      expect(times[1].difference(times[0]), const Duration(milliseconds: 500));
    });

    testWidgets('hover moves the mouse there, and from there to another part', (
      tester,
    ) async {
      final said = <String>[];
      expect(
        await run(
          tester,
          (options, emit) => stack([
            Control(onHover: (on) => said.add('control $on')),
            Control(part: 'panel', onHover: (on) => said.add('panel $on')),
          ]),
          steps: [
            {'hover': 'control'},
            {'hover': 'panel'},
          ],
          expect: {'events': <Object?>[]},
        ),
        isEmpty,
      );
      expect(said, [
        'control true',
        'control false',
        'panel true',
        // It goes when the case is over.
        'panel false',
      ]);
    });

    testWidgets(
      'key presses a key of a hardware keyboard, by its name on the web',
      (tester) async {
        const names = [
          'Escape',
          'ArrowDown',
          'Home',
          'PageUp',
          'F6',
          'ContextMenu',
          'Backspace',
          'k',
          'Space',
        ];
        final keys = <String>[];
        await run(
          tester,
          (options, emit) =>
              Control(onKey: (event) => keys.add(event.logicalKey.keyLabel)),
          steps: [
            focus,
            for (final name in names) {'key': name},
          ],
        );
        expect(keys, [
          'Escape',
          'Arrow Down',
          'Home',
          'Page Up',
          'F6',
          'Context Menu',
          'Backspace',
          'K',
          ' ',
        ]);
      },
    );

    for (final key in ['Enter', 'Space']) {
      testWidgets('key with $key presses what has the focus', (tester) async {
        expect(
          await run(
            tester,
            (options, emit) => Control(onPress: () => emit('onPress')),
            steps: [
              focus,
              {'key': key},
            ],
            expect: {
              'events': [
                ['onPress'],
              ],
              'focus': 'control',
            },
          ),
          isEmpty,
        );
      });
    }

    testWidgets('key with Shift+Tab goes back, and Tab goes on', (
      tester,
    ) async {
      Widget two(Json options, Emit emit) =>
          stack(const [Control(), Control(part: 'panel')]);
      const tab = {'key': 'Tab'};
      expect(
        await run(tester, two, steps: [tab, tab], expect: {'focus': 'panel'}),
        isEmpty,
      );
      expect(
        await run(
          tester,
          two,
          steps: [
            tab,
            tab,
            {'key': 'Shift+Tab'},
          ],
          expect: {'focus': 'control'},
        ),
        isEmpty,
      );
    });

    testWidgets('key with Tab leaves the last control, unless it is kept', (
      tester,
    ) async {
      Future<List<String>> leave(Widget component) => run(
        tester,
        (options, emit) => component,
        steps: [
          focus,
          {'key': 'Tab'},
        ],
        expect: {'focus': null},
      );
      expect(await leave(const Control()), isEmpty);
      // As in a Dialog, where Tab goes round.
      expect(await leave(FocusScope(child: const Control())), [
        'focus: expected nothing, found control',
      ]);
    });

    testWidgets('type with "kes" gives a text field three events', (
      tester,
    ) async {
      expect(
        await run(
          tester,
          (options, emit) => Writing(emit: emit),
          steps: [
            focus,
            {'type': 'kes'},
          ],
          expect: {
            'events': [
              ['onTextChange', 'k'],
              ['onTextChange', 'ke'],
              ['onTextChange', 'kes'],
            ],
            'options': {'text': 'kes'},
          },
        ),
        isEmpty,
      );
    });

    testWidgets('type with "kes" gives three keys where nothing takes a text', (
      tester,
    ) async {
      final letters = <String?>[];
      await run(
        tester,
        (options, emit) =>
            Control(onKey: (event) => letters.add(event.character)),
        steps: [
          focus,
          {'type': 'kes'},
        ],
      );
      expect(letters.nonNulls, ['k', 'e', 's']);
    });

    testWidgets('type puts its text in place of what is selected', (
      tester,
    ) async {
      expect(
        await run(
          tester,
          (options, emit) => Writing(
            emit: emit,
            start: 'the path',
            select: const TextSelection(baseOffset: 0, extentOffset: 3),
          ),
          steps: [
            focus,
            {'type': 'a'},
            {'key': 'Space'},
          ],
          expect: {
            'events': [
              ['onTextChange', 'a path'],
              ['onTextChange', 'a  path'],
            ],
          },
        ),
        isEmpty,
      );
    });

    testWidgets('key with Enter sends a text field off', (tester) async {
      expect(
        await run(
          tester,
          (options, emit) => Writing(emit: emit),
          steps: [
            focus,
            {'key': 'Enter'},
          ],
          expect: {
            'events': [
              ['onPress'],
            ],
          },
        ),
        isEmpty,
      );
    });

    testWidgets(
      'set changes options as the application does, and fires nothing',
      (tester) async {
        expect(
          await run(
            tester,
            (options, emit) => stack([
              box('control'),
              if (options['checked'] == true) box('panel'),
              Text('${options['label']}'),
            ]),
            options: {'label': 'Rows'},
            steps: [
              {
                'set': {'checked': true},
              },
            ],
            expect: {
              'options': {'checked': true, 'label': 'Rows'},
              'events': <Object?>[],
              'visible': {'panel': true},
            },
          ),
          isEmpty,
        );
      },
    );

    testWidgets('wait lets a timer run out that only waits', (tester) async {
      var ranOut = 0;
      Widget it(Json options, Emit emit) => waiting(4000, () => ranOut++);
      expect(await run(tester, it), isEmpty);
      expect(ranOut, 0, reason: 'without the step');
      await run(
        tester,
        it,
        steps: [
          {'wait': 3999},
        ],
      );
      expect(ranOut, 0, reason: 'one millisecond before');
      await run(
        tester,
        it,
        steps: [
          {'wait': 4000},
        ],
      );
      expect(ranOut, 1);
    });

    for (final (step, reason) in const [
      ({'press': 'panel'}, 'there is no part panel on the screen'),
      ({'focus': 'control'}, 'control cannot take the focus'),
      ({'key': 'Entre'}, 'no keyboard has a key Entre'),
    ]) {
      testWidgets('$step is a fault where it cannot be taken', (tester) async {
        expect(
          await run(
            tester,
            (options, emit) => box('control'),
            steps: [step],
            expect: {'focus': 'panel'},
          ),
          ['step $step: $reason'],
        );
      });
    }

    testWidgets('focus is a fault where only something in the part takes it', (
      tester,
    ) async {
      for (final field in const [Use('field', child: Control()), Control()]) {
        expect(
          await run(
            tester,
            (options, emit) => Part('panel', child: field),
            steps: [
              {'focus': 'panel'},
            ],
          ),
          ['step {focus: panel}: panel cannot take the focus'],
        );
      }
    });

    testWidgets(
      'focus is a fault where only what stands around the part takes it',
      (tester) async {
        expect(
          await run(
            tester,
            (options, emit) =>
                Part('panel', child: Focus(child: box('control'))),
            steps: [focus],
          ),
          ['step $focus: control cannot take the focus'],
        );
      },
    );

    // Nothing has the focus then, and that is not the part.
    for (final (how, component) in [
      (
        'with the key of the step',
        going(
          (isThere, go) => Living((_) {
            bool close(KeyEvent event) {
              go();
              return false;
            }

            HardwareKeyboard.instance.addHandler(close);
            return () => HardwareKeyboard.instance.removeHandler(close);
          }, child: isThere ? const Control() : const SizedBox.shrink()),
        ),
      ),
      (
        'when it gets the focus',
        going(
          (isThere, go) => Focus(
            canRequestFocus: false,
            onFocusChange: (on) => on ? go() : null,
            child: isThere ? const Control() : const SizedBox.shrink(),
          ),
        ),
      ),
      (
        'and what stood around it keeps the focus',
        going(
          (isThere, go) => Focus(
            onFocusChange: (on) => on ? go() : null,
            child: isThere ? box('control') : const SizedBox.shrink(),
          ),
        ),
      ),
    ]) {
      testWidgets('focus is a fault where the part goes $how', (tester) async {
        expect(
          await run(tester, (options, emit) => component, steps: [focus]),
          ['step $focus: control did not take the focus'],
        );
      });
    }

    for (final kind in ['press', 'hover', 'focus']) {
      testWidgets('$kind is a fault where the part has gone before', (
        tester,
      ) async {
        expect(
          await run(
            tester,
            (options, emit) => going(
              (isThere, go) =>
                  isThere ? Control(onPress: go) : const SizedBox.shrink(),
            ),
            steps: [
              press,
              {kind: 'control'},
            ],
          ),
          ['step {$kind: control}: there is no part control on the screen'],
        );
      });
    }
  });

  group('time', () {
    testWidgets(
      'goes on after the last step until nothing moves, loops aside',
      (tester) async {
        var ranOut = false;
        expect(
          await run(
            tester,
            (options, emit) => waiting(
              400,
              () => ranOut = true,
              child: Rising(child: looping(child: box('control'))),
            ),
            expect: {
              'visible': {'control': true},
              'moving': true,
            },
          ),
          isEmpty,
        );
        expect(ranOut, isFalse, reason: 'the movement ended after 300 ms');
      },
    );

    testWidgets('stands still between two steps', (tester) async {
      final times = <DateTime>[];
      await run(
        tester,
        (options, emit) => looping(
          child: Control(onDown: () => times.add(tester.binding.clock.now())),
        ),
        steps: [press, press],
      );
      expect(times, hasLength(2));
      expect(times[0], times[1]);
    });

    testWidgets(
      'goes on before a step until its part has come into the window',
      (tester) async {
        expect(
          await run(
            tester,
            (options, emit) =>
                Rising(child: Control(onPress: () => emit('onPress'))),
            steps: [press],
            expect: {
              'events': [
                ['onPress'],
              ],
            },
          ),
          isEmpty,
        );
      },
    );
  });

  group('the scene', () {
    /// What the component finds around it.
    Future<(Size, double, bool)> around(WidgetTester tester, Json more) async {
      late (Size, double, bool) seen;
      await run(
        tester,
        (options, emit) => Builder(
          builder: (context) {
            seen = (
              MediaQuery.sizeOf(context),
              MediaQuery.textScalerOf(context).scale(10),
              PmTheme.of(context).reduced,
            );
            return box('control');
          },
        ),
        more: more,
      );
      return seen;
    }

    testWidgets('is a phone of 390 by 812 with motion', (tester) async {
      expect(await around(tester, const {}), (const Size(390, 812), 10, false));
    });

    testWidgets('is what the case says', (tester) async {
      expect(
        await around(tester, const {
          'window': {'width': 639, 'height': 800},
          'motion': 'reduced',
          'textScale': 2,
        }),
        (const Size(639, 800), 20, true),
      );
    });

    testWidgets('lays the component out in that window', (tester) async {
      expect(
        await run(
          tester,
          (options, emit) => const Part('control', child: SizedBox.expand()),
          expect: {
            'size': {
              'control': {'width': 639, 'height': 800},
            },
          },
          more: const {
            'window': {'width': 639, 'height': 800},
          },
        ),
        isEmpty,
      );
    });
  });

  group('a fixture with a component called field', () {
    Widget form(Json options, Emit emit) => stack([
      Use(
        'field',
        child: Semantics(
          container: true,
          button: true,
          label: 'Another',
          child: Control(onPress: () => emit('onPress')),
        ),
      ),
      Semantics(
        container: true,
        button: true,
        label: 'Its own',
        child: const Control(),
      ),
    ]);
    Widget none(Json options, Emit emit) => const SizedBox.shrink();

    testWidgets('takes a step on field.control and is found by it', (
      tester,
    ) async {
      expect(
        await run(
          tester,
          none,
          fixtures: {'form': form},
          more: const {'fixture': 'form'},
          steps: [
            {'press': 'field.control'},
            {'focus': 'field.control'},
          ],
          expect: {
            'events': [
              ['onPress'],
            ],
            'focus': 'field.control',
            'visible': {'field.control': true, 'field.panel': false},
            'access': {'role': 'button', 'name': 'Its own'},
            'accessOf': {
              'field.control': {'name': 'Another'},
              'control': {'name': 'Its own'},
            },
            'place': [
              ['field.control', 'above', 'control'],
            ],
          },
        ),
        isEmpty,
      );
    });

    testWidgets('that nobody wrote is a fault', (tester) async {
      expect(await run(tester, none, more: const {'fixture': 'form'}), [
        'Trial has no fixture form',
      ]);
    });
  });
}
