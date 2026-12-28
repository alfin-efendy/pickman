// The point at which `press`, `hold` and `hover` strike a part: the middle, unless that belongs to
// another part and a point beside it does not.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/mounts.g.dart';

import 'contract.dart';
import 'trial.dart';

/// The card in the middle of the window, 16 from its sides. It takes a press and does nothing with it.
Widget _card({VoidCallback? onTap}) => Center(
  child: Part(
    'card',
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap ?? () {},
      child: const SizedBox(width: 358, height: 200),
    ),
  ),
);

Widget _scrim({VoidCallback? onTap, Widget? child}) => Part(
  'scrim',
  child: GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: onTap ?? () {},
    child: SizedBox.expand(child: child),
  ),
);

/// Hears a press beside the card, whatever gets it there.
Widget _besideCard(VoidCallback onTap, {required Widget child}) => Builder(
  builder: (context) => Listener(
    behavior: HitTestBehavior.opaque,
    onPointerUp: (event) {
      final place = Rect.fromCenter(
        center: MediaQuery.sizeOf(context).center(Offset.zero),
        width: 358,
        height: 200,
      );
      if (!place.contains(event.position)) onTap();
    },
    child: child,
  ),
);

/// A scrim with its card, by how the two stand to each other. Each hears a press on the scrim.
final _forms = <String, Widget Function(VoidCallback onScrim)>{
  'below the card': (onScrim) => Stack(
    children: [
      _scrim(onTap: onScrim),
      _card(),
    ],
  ),
  'around the card': (onScrim) => _scrim(onTap: onScrim, child: _card()),
  'around the card, without a press of its own': (onScrim) => _besideCard(
    onScrim,
    child: Part('scrim', child: SizedBox.expand(child: _card())),
  ),
  'around the card, and hears only what the card gets': (onScrim) =>
      _besideCard(
        onScrim,
        child: Part(
          'scrim',
          child: GestureDetector(
            onTap: () {},
            child: SizedBox.expand(child: _card()),
          ),
        ),
      ),
  'below the card, and shut off': (onScrim) => _besideCard(
    onScrim,
    child: Stack(
      children: [
        IgnorePointer(child: _scrim()),
        _card(),
      ],
    ),
  ),
  'below what has no name and takes every press': (onScrim) => _besideCard(
    onScrim,
    child: Stack(
      children: [
        _scrim(),
        GestureDetector(behavior: HitTestBehavior.opaque, onTap: () {}),
        _card(),
      ],
    ),
  ),
};

/// Shows the dialog until its scrim is pressed. An Alert Dialog has no answer to that.
Mount _dialog(
  Widget Function(VoidCallback onScrim) form, {
  bool isAlert = false,
}) {
  var isOpen = true;
  return (options, emit) => StatefulBuilder(
    builder: (context, change) => isOpen
        ? form(() {
            if (isAlert) return;
            change(() => isOpen = false);
            emit('onPress');
          })
        : const SizedBox.expand(),
  );
}

/// The part `control` stands at 50, 50 and is 100 by 40 large, in a square of 200. Its middle is at
/// 100, 70.
Widget _at(Rect place, Widget child) =>
    Positioned.fromRect(rect: place, child: child);

const _whole = Rect.fromLTWH(50, 50, 100, 40);

/// A part that takes a press.
Widget _pressed(String part, {Widget? child}) => Part(
  part,
  child: GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: () {},
    child: SizedBox.expand(child: child),
  ),
);

/// A square with these pieces, that tells where in it the pointer goes down, lets go and stands.
Mount _square(List<Widget> pieces) => (options, emit) {
  void tell(String what, PointerEvent event) {
    final Offset(:dx, :dy) = event.localPosition;
    emit('onTextChange', '$what $dx, $dy');
  }

  return Listener(
    behavior: HitTestBehavior.opaque,
    onPointerDown: (event) => tell('down', event),
    onPointerUp: (event) => tell('up', event),
    onPointerHover: (event) => tell('hover', event),
    child: SizedBox.square(dimension: 200, child: Stack(children: pieces)),
  );
};

const Json _focus = {'focus': 'control'};
const Json _press = {'press': 'control'};
const Json _hold = {
  'hold': {'part': 'control', 'ms': 500},
};
const Json _hover = {'hover': 'control'};

void main() {
  for (final MapEntry(key: what, value: form) in _forms.entries) {
    testWidgets('a scrim $what is struck beside it', (tester) async {
      const closes = {
        'events': [
          ['onPress'],
        ],
        'visible': {'card': false},
      };
      const stays = {
        'events': <Object?>[],
        'visible': {'card': true},
      };
      const tooMany =
          'events: expected [], found [["onPress"]]: ["onPress"] is too many';
      const gone = 'visible: card: expected true, found false';
      for (final window in const [
        {'width': 390, 'height': 812},
        // The card leaves 16 on each side.
        {'width': 390, 'height': 232},
      ]) {
        Future<List<String>> said(Json expect, {bool isAlert = false}) => run(
          tester,
          _dialog(form, isAlert: isAlert),
          steps: [
            {'press': 'scrim'},
          ],
          expect: expect,
          more: {'window': window},
        );
        expect(await said(closes), isEmpty);
        expect(await said(stays, isAlert: true), isEmpty);
        // So a case finds the Alert Dialog that closes on its scrim, and the Dialog that does not.
        expect(await said(stays), [tooMany, gone]);
        expect(await said(closes, isAlert: true), hasLength(2));
      }
    });
  }

  for (final (what, pieces) in [
    (
      'whose middle is free',
      [
        _at(_whole, _pressed('control')),
        _at(const Rect.fromLTWH(50, 50, 20, 40), _pressed('panel')),
      ],
    ),
    (
      'that is full of another one',
      [_at(_whole, _pressed('control', child: _pressed('panel')))],
    ),
    (
      'with round corners that is full of another one',
      [
        _at(
          _whole,
          Part(
            'control',
            child: ClipRRect(
              borderRadius: const BorderRadius.all(Radius.circular(20)),
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () {},
                child: _pressed('panel'),
              ),
            ),
          ),
        ),
      ],
    ),
    (
      'that takes no press',
      [_at(_whole, const Part('control', child: SizedBox.expand()))],
    ),
    (
      'that takes no press and lies on another one',
      [
        _at(_whole, _pressed('panel')),
        _at(_whole, const Part('control', child: SizedBox.expand())),
      ],
    ),
    (
      'that is shut off and lies on another one',
      [
        _at(_whole, _pressed('panel')),
        _at(_whole, IgnorePointer(child: _pressed('control'))),
      ],
    ),
    (
      'that lies under something of the part around it',
      [
        _at(
          _whole,
          Part(
            'panel',
            child: Stack(
              children: [
                _pressed('control'),
                const Positioned.fill(
                  child: ColoredBox(color: Color(0xFF000000)),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
    (
      'with another component inside, whose parts the contract does not name',
      [
        _at(
          _whole,
          Part(
            'control',
            child: Stack(children: [_pressed('thumb'), _pressed('label')]),
          ),
        ),
      ],
    ),
  ]) {
    testWidgets('a part $what is struck in its middle', (tester) async {
      for (final step in [_press, _hold]) {
        expect(
          await run(
            tester,
            _square(pieces),
            steps: [step],
            expect: {
              'events': [
                ['onTextChange', 'down 100.0, 70.0'],
                ['onTextChange', 'up 100.0, 70.0'],
              ],
            },
          ),
          isEmpty,
        );
      }
    });
  }

  testWidgets(
    'press, hold and hover strike the same point beside another part',
    (tester) async {
      final covered = _square([
        _at(_whole, _pressed('control')),
        // In the middle of it, 20 by 20.
        _at(const Rect.fromLTWH(90, 60, 20, 20), _pressed('panel')),
      ]);
      // A quarter of the way up and down lies under the other part, and a quarter of the way to the side
      // does not.
      const at = '87.75, 70.0';
      for (final (step, kinds) in [
        (_press, ['down', 'up']),
        (_hold, ['down', 'up']),
        (_hover, ['hover']),
      ]) {
        expect(
          await run(
            tester,
            covered,
            steps: [step],
            expect: {
              'events': [
                for (final kind in kinds) ['onTextChange', '$kind $at'],
              ],
            },
          ),
          isEmpty,
        );
      }
    },
  );

  testWidgets(
    'a part that lies wholly under another one is a fault that names that one',
    (tester) async {
      final under = _square([
        _at(_whole, const Control()),
        _at(_whole.inflate(4), _pressed('panel')),
      ]);
      for (final step in [_press, _hold, _hover]) {
        expect(
          await run(
            tester,
            under,
            steps: [step],
            expect: {'events': <Object?>[]},
          ),
          ['step $step: control lies under panel'],
        );
      }
      // The focus needs no point.
      expect(
        await run(tester, under, steps: [_focus], expect: {'focus': 'control'}),
        isEmpty,
      );
    },
  );
}
