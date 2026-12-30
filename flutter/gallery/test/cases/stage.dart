// The clock and the ears of a case: it draws frames, lets time go on, and listens for what is
// announced meanwhile.

import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/theme/looping.dart';

import 'access.dart';
import 'scene.dart';

/// Why a case cannot go on.
class StepFault implements Exception {
  const StepFault(this.reason);

  final String reason;
}

class Stage {
  Stage(this.tester);

  final WidgetTester tester;

  /// Every text that was announced by itself, in order.
  final List<String> announced = [];

  /// The text of each live region, by the number of its node.
  Map<int, String> _live = {};

  static const _frame = Duration(milliseconds: 16);

  /// How long something may move before it counts as a loop that does not say so.
  static const _longest = Duration(seconds: 10);

  /// Draws what has changed, without any time. A panel is there only after the frame that asked for
  /// it, so this takes a few.
  Future<void> draw() async {
    for (var frame = 0; frame < 3; frame++) {
      await tester.pump();
      listen();
    }
  }

  /// Lets time go on, also while nothing moves.
  Future<void> wait(Duration time) async {
    final clock = tester.binding.clock;
    final end = clock.now().add(time);
    for (;;) {
      final left = end.difference(clock.now());
      if (left <= Duration.zero) break;
      await tester.pump(left < _frame ? left : _frame);
      listen();
    }
    await draw();
  }

  /// Lets all motion end. A loop of the kit goes on for ever, and does not count.
  Future<void> settle() => _whileMoving(() => false);

  /// Lets time go on until the part can be reached, but only while something moves: a panel that has
  /// just opened may still be outside the window.
  Future<Placed> reach(String part) async {
    bool isThere() => switch (partCalled(part)) {
      final placed? => seenOf(placed) != null,
      null => false,
    };
    await _whileMoving(isThere);
    if (isThere()) return partCalled(part)!;
    throw StepFault('there is no part $part on the screen');
  }

  Future<void> _whileMoving(bool Function() isEnough) async {
    final clock = tester.binding.clock;
    final end = clock.now().add(_longest);
    while (!isEnough()) {
      if (!_moves) {
        // A movement that ends may begin the next one.
        await draw();
        if (!_moves) return;
      }
      if (!clock.now().isBefore(end)) {
        throw const StepFault(
          'something still moves after 10 s. A loop is a LoopingValue',
        );
      }
      await tester.pump(_frame);
      listen();
    }
  }

  /// Whether something moves that comes to an end. Each ticker asks for one call in each frame.
  bool get _moves => tickers > LoopingValue.moving;

  /// How many callbacks wait for the next frame. Not among them is that of an open `OverlayPortal`, which
  /// looks in each frame where its child stands and asks for none itself.
  int get tickers {
    var portals = 0;
    void visit(RenderObject object) {
      // Its class is private, but nothing else is laid out with the place of a child. That is what sets it
      // apart from a LayoutBuilder, whose render object has the same name.
      if (object
          is RenderAbstractLayoutBuilderMixin<
            OverlayChildLayoutInfo,
            RenderBox
          >) {
        portals++;
      }
      object.visitChildren(visit);
    }

    tester.binding.renderViews.forEach(visit);
    return SchedulerBinding.instance.transientCallbackCount - portals;
  }

  /// Whether anything still asks for another frame. Under the binding for devices the system asks
  /// for frames too, so there only tickers count.
  bool get asksForFrames =>
      tickers > 0 ||
      (tester.binding is AutomatedTestWidgetsFlutterBinding &&
          SchedulerBinding.instance.hasScheduledFrame);

  /// Takes down what is announced now. At the start, what stands on the page is not.
  void listen({bool atStart = false}) {
    final said = [
      for (final announcement in tester.takeAnnouncements())
        announcement.message,
    ];
    final live = {
      for (final node in nodesOfComponent())
        if (node.isLive) node.node.id: node.text,
    };
    for (final MapEntry(key: id, value: text) in live.entries) {
      if (text != '' && text != _live[id]) said.add(text);
    }
    _live = live;
    if (!atStart) announced.addAll(said);
  }
}
