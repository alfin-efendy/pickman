// The runner itself: a component with one fault is reported with what the case expects and what the
// runner found, and the same component without the fault passes the same case.

import 'dart:async';

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/use.dart';

import 'contract.dart';
import 'trial.dart';

const Json press = {'press': 'control'};

/// A button that is announced as this says.
Widget button({
  bool link = false,
  String label = 'Copy path',
  String? hint,
  String? value,
  bool? enabled,
  bool? selected,
}) => Semantics(
  container: true,
  button: !link,
  link: link,
  label: label,
  hint: hint,
  value: value,
  enabled: enabled,
  selected: selected,
  child: box('control'),
);

/// Says a text by itself when it is pressed.
Widget saying(String text) => Builder(
  builder: (context) => Control(
    onPress: () => SemanticsService.sendAnnouncement(
      View.of(context),
      text,
      TextDirection.ltr,
    ),
  ),
);

/// A live region whose text a press changes to this one.
Widget live(String text) {
  var pressed = false;
  return StatefulBuilder(
    builder: (context, change) => Semantics(
      container: true,
      liveRegion: true,
      label: pressed ? text : 'Before',
      child: Control(onPress: () => change(() => pressed = true)),
    ),
  );
}

void main() {
  void fault(
    String what, {
    required Json expected,
    List<Json> steps = const [],
    required Mount right,
    required Mount wrong,
    required String said,
  }) => testWidgets(what, (tester) async {
    expect(await run(tester, right, steps: steps, expect: expected), isEmpty);
    expect(await run(tester, wrong, steps: steps, expect: expected), [said]);
  });

  group('the runner reports', () {
    fault(
      'an event that is missing',
      steps: [press],
      expected: {
        'events': [
          ['onPress'],
          ['onCheckedChange', true],
        ],
      },
      right: (options, emit) => Control(
        onPress: () {
          emit('onPress');
          emit('onCheckedChange', true);
        },
      ),
      wrong: (options, emit) => Control(onPress: () => emit('onPress')),
      said:
          'events: expected [["onPress"],["onCheckedChange",true]], found [["onPress"]]: '
          '["onCheckedChange",true] is missing',
    );

    fault(
      'an event too many',
      steps: [press],
      expected: {
        'events': [
          ['onPress'],
        ],
      },
      right: (options, emit) => Control(onPress: () => emit('onPress')),
      wrong: (options, emit) => Control(
        onPress: () => emit('onPress'),
        onDown: () => emit('onPress'),
      ),
      said:
          'events: expected [["onPress"]], found [["onPress"],["onPress"]]: '
          '["onPress"] is too many',
    );

    fault(
      'an event with another value',
      steps: [press],
      expected: {
        'events': [
          ['onCheckedChange', true],
        ],
      },
      right: (options, emit) =>
          Control(onPress: () => emit('onCheckedChange', true)),
      wrong: (options, emit) =>
          Control(onPress: () => emit('onCheckedChange', null)),
      said:
          'events: expected [["onCheckedChange",true]], found [["onCheckedChange",null]]: '
          '["onCheckedChange",true] is missing, ["onCheckedChange",null] is too many',
    );

    fault(
      'two events out of order',
      steps: [press],
      expected: {
        'events': [
          ['onCheckedChange', true],
          ['onPress'],
        ],
      },
      right: (options, emit) => Control(
        onPress: () {
          emit('onCheckedChange', true);
          emit('onPress');
        },
      ),
      wrong: (options, emit) => Control(
        onPress: () {
          emit('onPress');
          emit('onCheckedChange', true);
        },
      ),
      said:
          'events: expected [["onCheckedChange",true],["onPress"]], '
          'found [["onPress"],["onCheckedChange",true]]: they are out of order',
    );

    fault(
      'an option',
      steps: [press],
      expected: {
        'options': {'checked': true},
      },
      right: (options, emit) =>
          Control(onPress: () => emit('onCheckedChange', true)),
      // The default of the contract stands for an option that nobody set.
      wrong: (options, emit) => const Control(),
      said: 'options: checked: expected true, found false',
    );

    fault(
      'an option that the component has set to nothing',
      steps: [press],
      expected: {
        'options': {'checked': false},
      },
      right: (options, emit) => const Control(),
      wrong: (options, emit) =>
          Control(onPress: () => emit('onCheckedChange', null)),
      said: 'options: checked: expected false, found nothing',
    );

    fault(
      'the focus',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': 'control'},
      right: (options, emit) => const Control(),
      wrong: (options, emit) =>
          stack(const [Control(focusable: false), Control(part: 'panel')]),
      said: 'focus: expected control, found panel',
    );

    fault(
      'the focus where nothing may have it',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': null},
      right: (options, emit) => const Control(focusable: false),
      wrong: (options, emit) => const Control(),
      said: 'focus: expected nothing, found control',
    );

    fault(
      'the focus where nothing may have it, in the overlay and in no part',
      expected: {'focus': null},
      right: (options, emit) => const Above(SizedBox(width: 40, height: 40)),
      wrong: (options, emit) => const Above(Taking()),
      said: 'focus: expected nothing, found something that is no part',
    );

    // As a card that the keyboard of a phone would cover if its field had the focus.
    for (final (what, field, name) in const [
      ('another component', Use('field', child: Control()), 'field.control'),
      ('another part of the contract', Control(), 'control'),
    ]) {
      fault(
        'the focus on $what inside the part that should have it',
        steps: [
          {'key': 'Tab'},
        ],
        expected: {'focus': 'panel'},
        right: (options, emit) => Part('panel', child: Focus(child: field)),
        wrong: (options, emit) => Part('panel', child: field),
        said: 'focus: expected panel, found $name',
      );
    }

    fault(
      'the focus on a part around the one that should have it',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': 'panel'},
      right: (options, emit) => const Focus(
        child: Part('panel', child: Use('field', child: Control())),
      ),
      wrong: (options, emit) => const Part(
        'control',
        child: Focus(
          child: Part('panel', child: Use('field', child: Control())),
        ),
      ),
      said: 'focus: expected panel, found control',
    );

    // A card that has it, or only its title; and a toast that has it, or its action.
    final whole = Part(
      'panel',
      child: Focus(child: stack([box('control'), box('row/a')])),
    );
    final title = Part(
      'panel',
      child: stack([Focus(child: box('control')), box('row/a')]),
    );
    fault(
      'the focus around a part in the one that should have it',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': 'panel'},
      right: (options, emit) => whole,
      wrong: (options, emit) => title,
      said: 'focus: expected panel, found control',
    );
    fault(
      'the focus of the part around the one that should have it, where that cannot take it',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': 'control'},
      right: (options, emit) => title,
      wrong: (options, emit) => whole,
      said: 'focus: expected control, found panel',
    );

    fault(
      'the focus around the component that should have it',
      steps: [
        {'key': 'Tab'},
      ],
      expected: {'focus': 'field.control'},
      right: (options, emit) => const Use('field', child: Control()),
      wrong: (options, emit) => Part(
        'control',
        child: Focus(child: Use('field', child: box('control'))),
      ),
      said: 'focus: expected field.control, found control',
    );

    testWidgets(
      'no fault where a part has the focus of what it brought along',
      (tester) async {
        // A button of the kit may call its part as the contract calls another one.
        for (final part in ['control', 'button']) {
          expect(
            await run(
              tester,
              (options, emit) => stack([
                const Control(),
                Part('panel', child: Control(part: part)),
              ]),
              steps: [
                {'key': 'Tab'},
                {'key': 'Tab'},
              ],
              expect: {'focus': 'panel'},
            ),
            isEmpty,
            reason: part,
          );
        }
      },
    );

    for (final (what, name, component) in [
      (
        'a part of another component, inside a part',
        'field.control',
        Part(
          'panel',
          child: Use('field', child: Focus(child: box('control'))),
        ),
      ),
      (
        'one part of a few, with another component in it',
        'control',
        Part(
          'panel',
          child: stack([
            const Focus(
              child: Part('control', child: Use('field', child: Control())),
            ),
            box('row/a'),
          ]),
        ),
      ),
    ]) {
      testWidgets('no fault where the focus stands around $what', (
        tester,
      ) async {
        expect(
          await run(
            tester,
            (options, emit) => component,
            steps: [
              {'key': 'Tab'},
            ],
            expect: {'focus': name},
          ),
          isEmpty,
        );
      });
    }

    for (final (how, hidden) in [
      ('is not there', (Widget panel) => const SizedBox.shrink()),
      ('is off stage', (Widget panel) => Offstage(child: panel)),
      ('has no opacity', (Widget panel) => Opacity(opacity: 0, child: panel)),
      (
        'has only content without opacity',
        (Widget panel) => Part(
          'panel',
          child: Stack(
            children: [
              Opacity(opacity: 0, child: panel),
              const Opacity(opacity: 0, child: Text('Rows')),
              const SizedBox.shrink(),
            ],
          ),
        ),
      ),
      (
        'lies outside the window',
        (Widget panel) =>
            Transform.translate(offset: const Offset(0, 900), child: panel),
      ),
      (
        'is cut off',
        (Widget panel) => SizedBox(
          height: 10,
          child: SingleChildScrollView(
            child: stack([const SizedBox(height: 20), panel]),
          ),
        ),
      ),
    ]) {
      fault(
        'a part that is visible, where the right one $how',
        expected: {
          'visible': {'control': true, 'panel': false},
        },
        right: (options, emit) => stack([box('control'), hidden(box('panel'))]),
        wrong: (options, emit) => stack([box('control'), box('panel')]),
        said: 'visible: panel: expected false, found true',
      );
    }

    // A box that hides its mark while it is not checked.
    const mark = Opacity(opacity: 0, child: Text('Mark'));
    for (final (what, drawn) in const [
      (
        'a fill around it',
        ColoredBox(
          color: Color(0xFF000000),
          child: Stack(children: [mark, mark]),
        ),
      ),
      ('a text beside it', Stack(children: [mark, Text('Rows')])),
    ]) {
      testWidgets('no fault where a part hides one content but draws $what', (
        tester,
      ) async {
        expect(
          await run(
            tester,
            (options, emit) => box('panel', child: drawn),
            expect: {
              'visible': {'panel': true},
            },
          ),
          isEmpty,
        );
      });
    }

    testWidgets('no fault in the place of what follows a part with one', (
      tester,
    ) async {
      final link = LayerLink();
      expect(
        await run(
          tester,
          (options, emit) => stack([
            Part(
              'control',
              child: CompositedTransformTarget(
                link: link,
                child: const SizedBox(
                  width: 100,
                  height: 48,
                  child: Stack(children: [mark, Text('Rows')]),
                ),
              ),
            ),
            CompositedTransformFollower(
              link: link,
              offset: const Offset(0, 48),
              child: box('panel'),
            ),
          ]),
          steps: [
            {'press': 'control'},
            // Draws the next frame.
            {
              'set': {'checked': true},
            },
          ],
          expect: {
            'place': [
              ['panel', 'below', 'control'],
            ],
          },
        ),
        isEmpty,
      );
    });

    fault(
      'the role',
      expected: {
        'access': {'role': 'button'},
      },
      right: (options, emit) => button(),
      wrong: (options, emit) => button(link: true),
      said: 'access: role: expected "button", found "link"',
    );

    // The contract gives the part `row` a role of its own.
    Widget row(String label) => Part(
      'row/$label',
      child: Semantics(
        container: true,
        button: true,
        label: label,
        child: const SizedBox(width: 100, height: 48),
      ),
    );

    fault(
      'the role, where only a part with one of its own has it',
      expected: {
        'access': {'role': 'button', 'name': 'Copy path'},
      },
      right: (options, emit) => stack([row('Copy path'), button()]),
      wrong: (options, emit) => stack([button(link: true), row('Copy path')]),
      said: 'access: role: expected "button", found "link"',
    );

    fault(
      'a role where none is expected, a part with one of its own aside',
      expected: {
        'access': {'role': 'none'},
        'accessOf': {
          'row/Rows': {'role': 'button'},
        },
      },
      right: (options, emit) => stack([box('control'), row('Rows')]),
      wrong: (options, emit) => stack([button(), row('Rows')]),
      said: 'access: role: expected "none", found "button"',
    );

    fault(
      'a role that no contract has a word for, where none is expected',
      expected: {
        'access': {'role': 'none'},
      },
      right: (options, emit) =>
          Semantics(container: true, label: 'Rows', child: box('control')),
      wrong: (options, emit) => Semantics(
        container: true,
        role: SemanticsRole.main,
        label: 'Rows',
        child: box('control'),
      ),
      said: 'access: role: expected "none", found "main"',
    );

    fault(
      'the name',
      expected: {
        'access': {'role': 'button', 'name': 'Copy path'},
      },
      right: (options, emit) => button(),
      wrong: (options, emit) => button(label: 'Copy'),
      said: 'access: name: expected "Copy path", found "Copy"',
    );

    fault(
      'the description, here of a single part',
      expected: {
        'accessOf': {
          'control': {'description': 'It is copied.'},
        },
      },
      right: (options, emit) => button(hint: 'It is copied.'),
      wrong: (options, emit) => button(),
      said: 'accessOf: control: description: expected "It is copied.", found nothing',
    );

    fault(
      'a state',
      expected: {
        'access': {'disabled': true},
      },
      right: (options, emit) => button(enabled: false),
      wrong: (options, emit) => button(enabled: true),
      said: 'access: disabled: expected true, found false',
    );

    fault(
      'a state that a screen reader does not get at all',
      expected: {
        'access': {'pressed': false},
      },
      right: (options, emit) => button(selected: false),
      wrong: (options, emit) => button(),
      said: 'access: pressed: expected false, found nothing',
    );

    fault(
      'the value',
      expected: {
        'access': {'value': 'Compact'},
      },
      right: (options, emit) => button(value: 'Compact'),
      wrong: (options, emit) => button(value: 'Wide'),
      said: 'access: value: expected "Compact", found "Wide"',
    );

    fault(
      'a component that is not announced',
      expected: {
        'access': {'role': 'button'},
      },
      right: (options, emit) => button(),
      wrong: (options, emit) => ExcludeSemantics(child: button()),
      said: 'access: role: expected "button", found nothing',
    );

    fault(
      'an announcement',
      steps: [press],
      expected: {
        'announced': ['Copied'],
      },
      right: (options, emit) => saying('Copied'),
      wrong: (options, emit) => saying('Copied twice'),
      said: 'announced: expected ["Copied"], found ["Copied twice"]',
    );

    fault(
      'the text of a live region',
      steps: [press],
      expected: {
        'announced': ['Copied'],
      },
      right: (options, emit) => live('Copied'),
      wrong: (options, emit) => live('Before'),
      said: 'announced: expected ["Copied"], found []',
    );

    fault(
      'the selected text',
      steps: [
        {'focus': 'control'},
      ],
      expected: {'selection': 'path'},
      right: (options, emit) => Writing(
        emit: emit,
        start: 'the path',
        select: const TextSelection(baseOffset: 4, extentOffset: 8),
      ),
      wrong: (options, emit) => Writing(
        key: const ValueKey('wrong'),
        emit: emit,
        start: 'the path',
        select: const TextSelection(baseOffset: 0, extentOffset: 3),
      ),
      said: 'selection: expected "path", found "the"',
    );

    fault(
      'a size',
      expected: {
        'size': {
          'control': {'width': 100, 'height': 48},
        },
      },
      // It may differ by 0.5.
      right: (options, emit) => box('control', width: 100.5),
      wrong: (options, emit) => box('control', width: 101),
      said: 'size: control: width: expected 100, found 101',
    );

    fault(
      'a movement that goes on',
      expected: {'moving': false},
      right: (options, emit) => box('control'),
      wrong: (options, emit) => looping(child: box('control')),
      said: 'moving: expected false, found true',
    );

    fault(
      'a movement that is missing',
      expected: {'moving': true},
      right: (options, emit) => looping(child: box('control')),
      wrong: (options, emit) => box('control'),
      said: 'moving: expected true, found false',
    );
  });

  group('the runner reports the place', () {
    for (final (relation, right, wrong) in const [
      ('above', Offset(0, -48), Offset(0, -47)),
      ('below', Offset(0, 48), Offset(0, 47)),
      ('before', Offset(-100, 0), Offset(-99, 0)),
      ('after', Offset(100, 0), Offset(99, 0)),
    ]) {
      Mount at(Offset offset) =>
          (options, emit) => Stack(
            clipBehavior: Clip.none,
            children: [
              box('control'),
              Transform.translate(offset: offset, child: box('panel')),
            ],
          );
      testWidgets(relation, (tester) async {
        final expected = {
          'place': [
            ['panel', relation, 'control'],
          ],
        };
        expect(await run(tester, at(right), expect: expected), isEmpty);
        expect(await run(tester, at(wrong), expect: expected), [
          startsWith(
            'place: expected panel $relation control, found panel at ',
          ),
        ]);
      });
    }

    testWidgets('inside', (tester) async {
      Mount of(double width) =>
          (options, emit) => box(
            'control',
            child: OverflowBox(
              maxWidth: 200,
              child: box('panel', width: width),
            ),
          );
      const expected = {
        'place': [
          ['panel', 'inside', 'control'],
        ],
      };
      expect(await run(tester, of(100), expect: expected), isEmpty);
      expect(await run(tester, of(102), expect: expected), hasLength(1));
    });

    testWidgets('before, where the text goes from right to left', (
      tester,
    ) async {
      Mount row(TextDirection direction) =>
          (options, emit) => Directionality(
            textDirection: TextDirection.rtl,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              textDirection: direction,
              children: [box('panel'), box('control')],
            ),
          );
      const expected = {
        'place': [
          ['panel', 'before', 'control'],
        ],
      };
      expect(
        await run(tester, row(TextDirection.rtl), expect: expected),
        isEmpty,
      );
      expect(
        await run(tester, row(TextDirection.ltr), expect: expected),
        hasLength(1),
      );
    });
  });

  group('the runner reports as well', () {
    testWidgets('a part that is not there', (tester) async {
      expect(
        await run(
          tester,
          (options, emit) => box('control'),
          expect: {
            'focus': 'panel',
            'visible': {'panel': true},
            'accessOf': {
              'panel': {'role': 'button'},
            },
            'size': {
              'panel': {'width': 10},
            },
            'place': [
              ['panel', 'below', 'control'],
            ],
          },
        ),
        [
          'focus: expected panel, found nothing',
          'visible: panel: expected true, found false',
          'accessOf: panel: there is no such part on the screen',
          'size: panel: there is no such part on the screen',
          'place: expected panel below control: there is no part panel on the screen',
        ],
      );
    });

    // The schema refuses such a key today. One that is new there must not pass unread.
    testWidgets('a key that the runner does not know', (tester) async {
      expect(
        await run(
          tester,
          (options, emit) => box('control'),
          expect: {'moving': false, 'colour': 'red'},
          more: {'orientation': 'landscape'},
        ),
        [
          'the runner does not know the key orientation of a case',
          'colour: the runner does not know this key',
        ],
      );
    });

    testWidgets('an error that the component throws', (tester) async {
      final faults = await run(
        tester,
        (options, emit) => throw StateError('no such icon'),
      );
      expect(faults, [contains('no such icon')]);
    });

    testWidgets('an error that it throws when it is taken away', (
      tester,
    ) async {
      Widget it(Json options, Emit emit) => Living(
        (_) =>
            () => throw StateError('no such timer'),
      );
      expect(await run(tester, it), [contains('no such timer')]);
      // What broke first is not lost by it.
      expect(await run(tester, it, expect: {'moving': true}), [
        contains('no such timer'),
        startsWith('moving: '),
      ]);
    });

    testWidgets('a timer that still runs when it has been taken away', (
      tester,
    ) async {
      late Timer timer;
      Mount it({required bool ends}) =>
          (options, emit) => Living((_) {
            timer = Timer(const Duration(hours: 1), () {});
            return () => ends ? timer.cancel() : null;
          });
      expect(await run(tester, it(ends: true)), isEmpty);
      expect(await run(tester, it(ends: false)), [
        'a timer still runs when it has been taken away',
      ]);
      timer.cancel();
    });

    // Flutter has both roles, but throws in debug builds where one is used.
    for (final role in [SemanticsRole.comboBox, SemanticsRole.tooltip]) {
      testWidgets('a component with the role ${role.name}', (tester) async {
        final faults = await run(
          tester,
          (options, emit) => Semantics(
            container: true,
            role: role,
            label: 'Copy path',
            child: box('control'),
          ),
        );
        expect(faults, isNotEmpty);
        expect(faults.first, contains('Missing checks for role $role'));
      });
    }

    testWidgets('a movement that is no loop of the kit and never ends', (
      tester,
    ) async {
      final faults = await run(
        tester,
        (options, emit) => Living((vsync) {
          final ticker = vsync.createTicker((_) {})..start();
          return ticker.dispose;
        }),
      );
      expect(faults, [
        'something still moves after 10 s. A loop is a LoopingValue',
      ]);
    });
  });
}
