// When nothing moves, nothing is drawn again (R15): an example that has come to rest asks for no frame.

import 'package:flutter/scheduler.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/stage.dart';
import 'alone.dart';

/// For this long nothing may ask for a frame. A toast stays for 4 seconds, so a page rests only when
/// its toast has gone.
const _quiet = Duration(seconds: 5);

/// How often something may still come once and draw, before it counts as going on for ever.
const _rounds = 6;

/// What keeps [example] from resting, before its steps and after them. An empty list says that it
/// rests. One that moves for ever is left out.
Future<List<String>> unrestOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
}) async {
  if (example.moves) return const [];
  final faults = <String>[];
  for (final steps in [false, if (example.steps.isNotEmpty) true]) {
    try {
      final alone = await Alone.show(tester, example, contract: contract);
      if (steps) await alone.takeSteps();
      if (await _unrest(alone.stage) case final fault?) {
        faults.add(steps ? '$fault, after its steps' : fault);
      }
      await alone.end();
    } on StepFault catch (fault) {
      faults.add(fault.reason);
    }
  }
  return faults;
}

Future<String?> _unrest(Stage stage) async {
  for (var round = 0; round < _rounds; round++) {
    await stage.settle();
    if (stage.asksForFrames) continue;
    // Time without any frame: a frame that is asked for meanwhile stays asked for.
    await stage.tester.binding.delayed(_quiet);
    if (!stage.asksForFrames) return null;
  }
  return SchedulerBinding.instance.transientCallbackCount > 0
      ? 'a ticker runs, although nothing says that it moves'
      : 'it is drawn again and again, although nothing moves';
}
