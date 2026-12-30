// What opens and closes leaves nothing behind (R20): after 200 times there are as many listeners, timers,
// frames and elements as before.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/panel.dart';
import 'package:pickman/src/shared/panel_stack.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/stage.dart';
import 'alone.dart';
import 'heap.dart';

const _openings = 200;

/// Flutter makes some things only when it needs them first, which may be while the sweep counts. So many
/// more objects of one class are no leak.
const _madeOnce = 4;

/// So often it opens before anything is counted, because Flutter keeps some things from the first time.
const _before = 10;

const _frame = Duration(milliseconds: 50);
const _frames = 200;

/// Whether a component opens and closes in Flutter.
bool opens(CaseContract contract) =>
    switch ((contract.json['options']! as Json)['open']) {
      final Json open => isHere(open),
      _ => false,
    };

/// What [example] leaves behind when its option `open` goes to yes and back to no again and again, half of
/// the times by Escape, or why it cannot be asked: no panel comes and goes each time. An empty list says that
/// nothing is wrong. The first example of a page is none for this, because nothing sets its options.
Future<List<String>> leaksOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
  int openings = _openings,
}) async {
  final alone = await Alone.show(tester, example, contract: contract);
  final mounted = tester.state<MountedState>(find.byType(Mounted));

  Future<void> rest() async {
    await tester.pump();
    for (var frame = 0; alone.stage.asksForFrames; frame++) {
      if (frame == _frames) {
        throw const StepFault('it still asks for frames after 10 s');
      }
      await tester.pump(_frame);
    }
  }

  // A panel is there once it stands in the stack and in the tree, and gone when it is in neither.
  void check({required bool isOpen, required String after}) {
    final isInStack = panelStack.panels.isNotEmpty;
    final bodies = find.byType(PanelBody, skipOffstage: false);
    final isInTree = bodies.evaluate().isNotEmpty;
    if (isOpen && !(isInStack && isInTree)) {
      throw StepFault('no panel is there after $after');
    }
    if (!isOpen && (isInStack || isInTree)) {
      throw StepFault('a panel is there after $after');
    }
  }

  Future<void> set({required bool open}) async {
    mounted.set({'open': open});
    await rest();
    check(isOpen: open, after: '`open` is ${open ? 'yes' : 'no'}');
  }

  Future<void> openAndClose(int times) async {
    for (var time = 0; time < times; time++) {
      await set(open: true);
      if (time.isEven) {
        await tester.sendKeyEvent(LogicalKeyboardKey.escape);
        await rest();
        check(isOpen: false, after: 'Escape');
      }
      await set(open: false);
    }
  }

  // What a test itself waits for holds closures too, until the real clock has gone on.
  Future<_Count> count() async {
    for (var turn = 0; turn < 3; turn++) {
      await tester.idle();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 5)),
      );
    }
    return _Count();
  }

  try {
    await set(open: false);
    await openAndClose(_before);
    final before = await count();
    await openAndClose(openings);
    return (await count()).leftSince(before, openings);
  } on StepFault catch (fault) {
    return [fault.reason];
  } finally {
    await alone.end();
  }
}

/// How much there is at one moment, at which nothing asks for a frame. The listeners and the timers are among
/// what is held in memory: a listener is a closure in a list, and a test has a class of its own for a timer
/// that waits.
class _Count {
  _Count()
    : elements = _elementsIn(WidgetsBinding.instance.rootElement!),
      held = objectsHeld();

  final int elements;
  final Held held;

  static int _elementsIn(Element element) {
    var count = 1;
    element.visitChildren((child) => count += _elementsIn(child));
    return count;
  }

  List<String> leftSince(_Count before, int openings) {
    final all = _more(held.all, before.held.all);
    final inLists = _more(held.inLists, before.held.inLists);
    return [
      if (elements != before.elements)
        'there are $elements elements in the tree and not ${before.elements}',
      for (final MapEntry(key: name, value: more) in all.entries)
        '$openings openings leave $more ${_called(name)} behind',
      // The same object again and again.
      for (final MapEntry(key: name, value: more) in inLists.entries)
        if (!all.containsKey(name))
          '$openings openings leave $more ${_called(name)} in a list',
    ];
  }

  /// How many more there are [now] of each class of which there are more.
  static Map<String, int> _more(
    Map<String, int> now,
    Map<String, int> before,
  ) => {
    for (final MapEntry(key: name, value: count) in now.entries)
      if (count - (before[name] ?? 0) case final more
          when more > (name == _timer ? 0 : _madeOnce))
        name: more,
  };
}

/// The class of a timer in a test.
const _timer = 'FakeTimer';

String _called(String name) => switch (name) {
  '_Closure' => 'listeners or other closures',
  _timer => 'timers',
  _ => 'objects of the class $name',
};
