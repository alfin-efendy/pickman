// What opens and closes leaves nothing behind (R20): after 200 times there are as many listeners, timers,
// frames and elements as before.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/stage.dart';
import 'alone.dart';
import 'heap.dart';

const _openings = 200;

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
/// the times by Escape. An empty list says that nothing does. The first example of a page cannot be asked,
/// because nothing sets its options.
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

  Future<void> openAndClose(int times) async {
    for (var time = 0; time < times; time++) {
      mounted.set({'open': true});
      await rest();
      if (time.isEven) {
        await tester.sendKeyEvent(LogicalKeyboardKey.escape);
        await rest();
      }
      mounted.set({'open': false});
      await rest();
    }
  }

  try {
    mounted.set({'open': false});
    await rest();
    await openAndClose(_before);
    final before = _Count();
    await openAndClose(openings);
    return _Count().leftSince(before, openings);
  } on StepFault catch (fault) {
    return [fault.reason];
  } finally {
    await alone.end();
  }
}

/// How much there is at one moment, at which nothing asks for a frame. The listeners and the timers are among what is held in memory: a
/// listener is a closure, and a test has a class of its own for a timer that waits.
class _Count {
  _Count()
    : elements = _elementsIn(WidgetsBinding.instance.rootElement!),
      held = objectsHeld();

  final int elements;
  final Map<String, int> held;

  static int _elementsIn(Element element) {
    var count = 1;
    element.visitChildren((child) => count += _elementsIn(child));
    return count;
  }

  List<String> leftSince(_Count before, int openings) => [
    if (elements != before.elements)
      'there are $elements elements in the tree and not ${before.elements}',
    for (final MapEntry(key: name, value: count) in held.entries)
      if (count - (before.held[name] ?? 0) case final more
          when more >= openings ~/ 2)
        '$openings openings leave $more ${_called(name)} behind',
  ];
}

String _called(String name) => switch (name) {
  '_Closure' => 'listeners or other closures',
  'FakeTimer' => 'timers',
  _ => 'objects of the class $name',
};
