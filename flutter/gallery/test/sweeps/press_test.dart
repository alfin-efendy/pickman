// The sweep for press areas, proven with trial examples that each leave a finger too little room.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/press_reach.dart';
import 'package:pickman_gallery/choices.dart';
import 'package:pickman_gallery/frame.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'press.dart';
import 'trial_page.dart';

/// A button of this size. Pressing it does [onPress].
Widget button(
  String name, {
  double width = 48,
  double height = 48,
  VoidCallback? onPress,
}) => Semantics(
  container: true,
  button: true,
  label: name,
  child: GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: onPress ?? () {},
    child: SizedBox(width: width, height: height),
  ),
);

/// A button of 48 by 48 that sees the finger itself, as for its pressed look, around [child].
Widget watching(String name, Widget child) => Semantics(
  container: true,
  button: true,
  label: name,
  child: Listener(
    behavior: HitTestBehavior.opaque,
    onPointerDown: (_) {},
    child: SizedBox.square(dimension: 48, child: Center(child: child)),
  ),
);

/// Is pressed up to [more] outside its edges too, and takes no room for that.
class Reaching extends SingleChildRenderObjectWidget {
  const Reaching(this.more, {super.key, required super.child});

  final double more;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderReaching(more);
}

class _RenderReaching extends RenderProxyBox {
  _RenderReaching(this.more);

  final double more;

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) =>
      (Offset.zero & size).inflate(more).contains(position) &&
      child!.hitTest(result, position: size.center(Offset.zero));
}

/// Drawn 40 by 40 and pressed on 48 by 48.
Widget small(String name) =>
    Reaching(4, child: button(name, width: 40, height: 40));

/// A text of the usual size: 20 high.
Widget text(String words) => Text(words, softWrap: false);

/// A row with room around its children, for what reaches out of their edges.
Widget row(double gap, List<Widget> children) => SizedBox(
  height: 64,
  child: Row(
    mainAxisSize: MainAxisSize.min,
    spacing: gap,
    children: [const SizedBox(width: 8), ...children, const SizedBox(width: 8)],
  ),
);

/// Two Switches of the kit, each in a `Row` that is as low as it is, with [gap] between the rows.
Widget switches(double gap) => Column(
  mainAxisSize: MainAxisSize.min,
  spacing: gap,
  children: [
    for (final name in ['Sound', 'Motion'])
      Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          text(name),
          PmSwitch(label: name),
        ],
      ),
  ],
);

typedef _Trial = (String name, String fault, Mount mount, Json example);

const _press = {
  'do': [
    {'press': 'control'},
  ],
};

/// Hears of each press on the page from above, and hides nothing of the page.
const closing = Above(
  Listener(
    behavior: HitTestBehavior.translucent,
    onPointerDown: _closes,
    child: SizedBox.expand(),
  ),
);

/// The same as a panel of the kit has it, which closes with a press outside.
final watched = Above(
  PressWatch(
    onDown: _closes,
    leaves: (_) => false,
    child: const SizedBox.expand(),
  ),
);

void _closes(PointerDownEvent event) {}

void main() {
  Future<List<String>> sweep(WidgetTester tester, Mount mount, Json example) =>
      smallPressesOf(tester, exampleOf(mount, example), contract: trial);

  for (final (name, fault, mount, example) in <_Trial>[
    (
      'a button that is 47 wide',
      '"Save" is 47 by 48',
      (_, _) => button('Save', width: 47),
      const {},
    ),
    (
      'a button that is 47 wide under a panel that a press outside closes',
      '"Save" is 47 by 48',
      (_, _) => stack([button('Save', width: 47), watched]),
      const {},
    ),
    (
      'a Switch under such a panel that something around it clips',
      '"Motion" is 48 by 28',
      (_, _) =>
          stack([const ClipRect(child: PmSwitch(label: 'Motion')), watched]),
      const {},
    ),
    (
      'the same under what hears of each press and is none of the kit',
      '"Motion" is 48 by 28',
      (_, _) =>
          stack([const ClipRect(child: PmSwitch(label: 'Motion')), closing]),
      const {},
    ),
    (
      'a button that is 47 high',
      '"Save" is 100 by 47',
      (_, _) => button('Save', width: 100, height: 47),
      const {},
    ),
    (
      'a small area that no role is given',
      '"Save" is ',
      (_, _) => GestureDetector(onTap: () {}, child: text('Save')),
      const {},
    ),
    (
      'a small button whose area does not reach out far enough',
      '"Save" is 46 by 46',
      (_, _) => Reaching(3, child: button('Save', width: 40, height: 40)),
      const {},
    ),
    (
      'an area that something around it cuts off',
      '"Save" is 48 by 40',
      (_, _) => SizedBox(
        height: 40,
        child: Center(widthFactor: 1.5, child: small('Save')),
      ),
      const {},
    ),
    (
      'an area that something stands on',
      '"Save" is 100 by 24',
      (_, _) => Stack(
        children: [
          button('Save', width: 100),
          const Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: 24,
            child: ColoredBox(color: Color(0xFF000000)),
          ),
        ],
      ),
      const {},
    ),
    (
      'a button that only a screen reader can press',
      '"Save" cannot be pressed with a finger',
      (_, _) => Semantics(
        button: true,
        label: 'Save',
        onTap: () {},
        child: const SizedBox.square(dimension: 48),
      ),
      const {},
    ),
    (
      'two areas that overlap where they reach out',
      '"Cut" and "Copy" overlap',
      (_, _) => row(7, [small('Cut'), small('Copy')]),
      const {},
    ),
    (
      'two Switches whose areas overlap between their rows',
      '"Sound" and "Motion" overlap',
      (_, _) => switches(19),
      const {},
    ),
    (
      'a Switch that something around it clips',
      '"Motion" is 48 by 28',
      (_, _) => const ClipRect(child: PmSwitch(label: 'Motion')),
      const {},
    ),
    (
      'two large areas of which one lies on the edge of the other',
      '"Cut" and "Copy" overlap',
      (_, _) => SizedBox(
        width: 200,
        height: 48,
        child: Stack(
          children: [
            button('Cut', width: 100),
            Positioned(left: 90, child: button('Copy', width: 100)),
          ],
        ),
      ),
      const {},
    ),
    (
      'a button that sees the finger where it hears no tap',
      '"Save" is 40 by 40',
      (_, _) => watching(
        'Save',
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {},
          child: const SizedBox.square(dimension: 40),
        ),
      ),
      const {},
    ),
    for (final (name, behavior) in const [
      ('something that takes all its presses', HitTestBehavior.opaque),
      (
        // It lets a press through, and Flutter gives the tap to the first that hears it.
        'something that hears each press before it does',
        HitTestBehavior.translucent,
      ),
    ])
      (
        'a button under $name',
        '"Save" and something without a name overlap',
        (_, _) => Stack(
          children: [
            button('Save', width: 100),
            Positioned.fill(
              child: GestureDetector(behavior: behavior, onTap: () {}),
            ),
          ],
        ),
        const {},
      ),
    for (final behavior in const [
      HitTestBehavior.opaque,
      HitTestBehavior.translucent,
    ])
      (
        'a button under something ${behavior.name} that no screen reader knows',
        '"Save" cannot be pressed with a finger',
        (_, _) => Stack(
          children: [
            button('Save', width: 100),
            Positioned.fill(
              child: GestureDetector(
                behavior: behavior,
                excludeFromSemantics: true,
                onTap: () {},
              ),
            ),
          ],
        ),
        const {},
      ),
    (
      'a button in another one',
      '"Row" and "Delete" overlap',
      (_, _) => Semantics(
        container: true,
        button: true,
        label: 'Row',
        explicitChildNodes: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {},
          child: Padding(
            padding: const EdgeInsets.only(left: 100),
            child: button('Delete'),
          ),
        ),
      ),
      const {},
    ),
    (
      'what a step has opened',
      '"Save" is 47 by 48, not 48 by 48, after its steps',
      (options, emit) => stack([
        Control(onPress: () => emit('onCheckedChange', true)),
        if (options['checked'] == true) button('Save', width: 47),
      ]),
      _press,
    ),
  ]) {
    testWidgets('finds $name', (tester) async {
      expect(await sweep(tester, mount, example), [contains(fault)]);
    });
  }

  testWidgets('finds areas that the row around both cuts off', (tester) async {
    final faults = await sweep(
      tester,
      (_, _) =>
          SizedBox(height: 40, child: row(8, [small('Cut'), small('Copy')])),
      const {},
    );
    expect(faults, [
      contains('"Cut" is 48 by 40'),
      contains('"Copy" is 48 by 40'),
    ]);
  });

  for (final (name, _, mount, example) in <_Trial>[
    ('a button of 48 by 48', '', (_, _) => button('Save'), const {}),
    // Alone, without room of its own around it. The last one is as low as the action of a Toast.
    for (final (name, width, height, more) in const [
      ('a button of 40', 90.0, 40.0, 4.0),
      ('a switch of 28', 48.0, 28.0, 10.0),
      ('an action of 24', 60.0, 24.0, 12.0),
    ])
      (
        '$name whose area reaches out',
        '',
        (_, _) => Reaching(
          more,
          child: button(name, width: width, height: height),
        ),
        const {},
      ),
    (
      'two Switches whose areas reach out of their rows',
      '',
      (_, _) => switches(20),
      const {},
    ),
    (
      'a button that hears the finger without any gesture',
      '',
      (_, _) => watching('Save', const SizedBox.shrink()),
      const {},
    ),
    (
      'two areas that touch each other',
      '',
      (_, _) => row(8, [small('Cut'), small('Copy')]),
      const {},
    ),
    (
      'a control that is disabled',
      '',
      (_, _) => Semantics(
        button: true,
        enabled: false,
        label: 'Save',
        child: const SizedBox(width: 40, height: 40),
      ),
      const {},
    ),
    (
      'a label, whose press leads to its control',
      '',
      (_, _) => stack([
        GestureDetector(
          excludeFromSemantics: true,
          onTap: () {},
          child: text('Name'),
        ),
        button('Save'),
      ]),
      const {},
    ),
    (
      'a scrim, on which the panel stands',
      '',
      (_, _) => Stack(
        children: [
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {},
            ),
          ),
          Padding(padding: const EdgeInsets.all(48), child: button('Save')),
        ],
      ),
      const {},
    ),
    (
      'a button on a scrim, to which one has to scroll',
      '',
      (_, _) => Stack(
        children: [
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {},
            ),
          ),
          Padding(
            // What is out of view stands before the scrim too.
            padding: const EdgeInsets.fromLTRB(48, 48, 210, 48),
            child: SizedBox(
              width: 100,
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final name in ['Cut', 'Copy', 'Paste'])
                      button(name, width: 100),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
      const {},
    ),
    // Each lets the finger through and hears no tap, so the tap is the button's.
    for (final (name, cover) in [
      ('only a long press', GestureDetector(onLongPress: () {})),
      (
        'only a double tap',
        GestureDetector(excludeFromSemantics: true, onDoubleTap: () {}),
      ),
      ('nothing now', GestureDetector()),
    ])
      (
        'a button under something that hears $name',
        '',
        (_, _) => Stack(
          children: [
            button('Save', width: 100),
            Positioned.fill(child: cover),
          ],
        ),
        const {},
      ),
    (
      'a small control of the kit under a panel that a press outside closes',
      '',
      (_, _) => stack([
        const PmButton(label: 'Below', size: PmButtonSize.sm),
        watched,
      ]),
      const {},
    ),
    (
      'a page under a panel',
      '',
      (_, _) => Stack(
        children: [
          button('Below', width: 358, height: 780),
          // It leaves only an edge of what is below.
          Above(
            ColoredBox(
              color: const Color(0xFF000000),
              child: SizedBox(
                width: 330,
                height: 760,
                child: Align(
                  alignment: Alignment.bottomCenter,
                  child: button('Save'),
                ),
              ),
            ),
          ),
        ],
      ),
      const {},
    ),
    (
      'a row that scrolls sideways and shows a piece of its last button',
      '',
      (_, _) => row(8, [
        SizedBox(
          width: 100,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final name in ['Cut', 'Copy', 'Paste'])
                  button(name, width: 60),
              ],
            ),
          ),
        ),
        button('Next'),
      ]),
      const {},
    ),
    (
      'a button at the end of a long page',
      '',
      (_, _) => Padding(
        padding: const EdgeInsets.only(top: 760),
        child: button('Save'),
      ),
      const {},
    ),
    (
      'a text field, which takes a press in its padding too',
      '',
      (_, emit) => Semantics(
        container: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {},
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 17),
            child: Writing(emit: emit),
          ),
        ),
      ),
      const {},
    ),
    (
      'a text field, whose padding says nothing to a screen reader',
      '',
      (_, emit) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        excludeFromSemantics: true,
        onTap: () {},
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 17),
          child: Writing(emit: emit),
        ),
      ),
      const {},
    ),
    (
      'a page that is dragged',
      '',
      (_, _) =>
          GestureDetector(onVerticalDragUpdate: (_) {}, child: button('Save')),
      const {},
    ),
    (
      'a button that shrinks while it is held',
      '',
      (options, emit) {
        var down = false;
        return StatefulBuilder(
          builder: (context, setState) => Transform.scale(
            scale: down ? 0.9 : 1,
            child: Control(
              onDown: () => setState(() => down = true),
              onUp: () => setState(() => down = false),
              onPress: () {},
            ),
          ),
        );
      },
      const {
        'do': [
          {
            'hold': {'part': 'control', 'ms': 500},
          },
        ],
      },
    ),
  ]) {
    testWidgets('leaves $name alone', (tester) async {
      expect(await sweep(tester, mount, example), isEmpty);
    });
  }

  testWidgets('a press reaches the area around an example on its page too', (
    tester,
  ) async {
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(390, 2000);
    addTearDown(tester.view.reset);
    final pressed = <String>[];
    GalleryExample low(String name) => GalleryExample(
      name,
      (_) => Reaching(
        12,
        child: button(
          name,
          width: 60,
          height: 24,
          onPress: () => pressed.add(name),
        ),
      ),
    );
    await tester.pumpWidget(
      GalleryApp(
        choices: const Choices(),
        onGenerateRoute: (settings) => PageRouteBuilder<void>(
          settings: settings,
          pageBuilder: (_, _, _) =>
              PageFrame(GalleryPage('trial', [low('first'), low('last')])),
        ),
      ),
    );
    await tester.pumpAndSettle();
    for (final name in ['first', 'last']) {
      final area = tester.getRect(find.bySemanticsLabel(name).last).inflate(11);
      for (final point in [
        area.centerLeft,
        area.topCenter,
        area.centerRight,
        area.bottomCenter,
      ]) {
        await tester.tapAt(point);
        expect(pressed, [name], reason: '$name at $point');
        pressed.clear();
      }
    }
  });
}
