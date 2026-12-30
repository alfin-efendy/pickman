// The sweep for rest, proven with trial examples that each keep one thing going.

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/mounts.g.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'rest.dart';
import 'trial_page.dart';

const _second = Duration(seconds: 1);

/// Is built anew [times] times, each [every] after the one before.
class _Again extends StatefulWidget {
  const _Again(this.every, {this.times = 1000});

  final Duration every;
  final int times;

  @override
  State<_Again> createState() => _AgainState();
}

class _AgainState extends State<_Again> {
  var _count = 0;
  late final Timer _timer = Timer.periodic(widget.every, (timer) {
    setState(() => _count++);
    if (_count == widget.times) timer.cancel();
  });

  @override
  void initState() {
    super.initState();
    _timer;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text('$_count');
}

/// Turns for ever, and is no loop of the kit.
Widget turning(Json options, Emit emit) => Living((vsync) {
  final controller = AnimationController(vsync: vsync, duration: _second)
    ..repeat();
  return controller.dispose;
});

/// Asks for the next frame in each one, without a ticker.
class _Asking extends StatefulWidget {
  const _Asking();

  @override
  State<_Asking> createState() => _AskingState();
}

class _AskingState extends State<_Asking> {
  void _ask() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!mounted) return;
    setState(() {});
    _ask();
  });

  @override
  void initState() {
    super.initState();
    _ask();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

/// [child] in a panel that follows its place, as those of the kit do. Flutter looks in each frame where that
/// is, and asks for none.
Widget following(Widget child) => OverlayPortal.overlayChildLayoutBuilder(
  controller: OverlayPortalController()..show(),
  overlayChildBuilder: (_, _) => Center(child: child),
  child: const SizedBox(width: 100, height: 48),
);

void main() {
  Future<List<String>> sweep(
    WidgetTester tester,
    Mount mount, [
    Json example = const {},
  ]) => unrestOf(tester, exampleOf(mount, example), contract: trial);

  const moves = 'something still moves after 10 s';
  const runs = 'a ticker runs';
  const draws = 'it is drawn again and again';
  for (final (name, fault, mount, example) in <(String, String, Mount, Json)>[
    ('a ticker that runs', moves, turning, const {}),
    (
      'a loop of the kit that is not marked',
      runs,
      (_, _) => looping(),
      const {},
    ),
    (
      'a ticker in an open panel',
      moves,
      (options, emit) => following(turning(options, emit)),
      const {},
    ),
    (
      'a loop of the kit in an open panel',
      runs,
      (_, _) => following(looping()),
      const {},
    ),
    (
      'a frame that is asked for in each frame',
      draws,
      (_, _) => const _Asking(),
      const {},
    ),
    (
      'a timer that draws again and again',
      draws,
      (_, _) => const _Again(_second),
      const {},
    ),
    (
      'a timer that draws every four seconds',
      draws,
      (_, _) => const _Again(Duration(seconds: 4)),
      const {},
    ),
    (
      'a ticker that a step has started',
      moves,
      (options, emit) => stack([
        Control(onPress: () => emit('onCheckedChange', true)),
        if (options['checked'] == true) turning(options, emit),
      ]),
      const {
        'do': [
          {'press': 'control'},
        ],
      },
    ),
  ]) {
    testWidgets('finds $name', (tester) async {
      expect(await sweep(tester, mount, example), [contains(fault)]);
    });
  }

  for (final (name, mount, example) in <(String, Mount, Json)>[
    ('what does not move', (_, _) => box('control'), const {}),
    ('an open panel', (_, _) => following(box('panel')), const {}),
    ('what moves for ever and says so', turning, const {'moves': true}),
    (
      'what has moved and arrived',
      (_, _) => Living((vsync) {
        final controller = AnimationController(vsync: vsync, duration: _second)
          ..forward();
        return controller.dispose;
      }),
      const {},
    ),
    (
      'a timer that waits once, such as that of a toast',
      (_, _) => const _Again(Duration(seconds: 4), times: 1),
      const {},
    ),
    (
      'the caret of a text field',
      (_, emit) => Writing(emit: emit),
      const {
        'do': [
          {'focus': 'control'},
        ],
      },
    ),
  ]) {
    testWidgets('leaves $name alone', (tester) async {
      expect(await sweep(tester, mount, example), isEmpty);
    });
  }
}
