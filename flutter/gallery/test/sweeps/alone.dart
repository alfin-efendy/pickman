// One example of the gallery alone in its window, with the steps that lead to its picture. The
// pictures and the three sweeps all look at an example this way.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/choices.dart';
import 'package:pickman_gallery/frame.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/stage.dart';
import '../cases/steps.dart';

/// The window of an example that names none.
const phone = Size(390, 812);

/// The contract of a page that shows no component, such as `tokens`.
final noContract = CaseContract(const {
  'name': '',
  'options': <String, Object?>{},
  'parts': <String, Object?>{},
  'access': <String, Object?>{},
});

/// What [look] finds wrong with [example], each time from its start: before its steps, and after them.
/// What is wrong both times is named once.
Future<List<String>> faultsOf(
  WidgetTester tester,
  GalleryExample example,
  Future<List<String>> Function(Alone alone) look, {
  CaseContract? contract,
  double textScale = 1,
  bool letGo = false,
}) async {
  final faults = <String>[];
  for (final steps in [false, if (example.steps.isNotEmpty) true]) {
    try {
      final alone = await Alone.show(
        tester,
        example,
        contract: contract,
        textScale: textScale,
      );
      if (steps) await alone.takeSteps(letGo: letGo);
      for (final fault in await look(alone)) {
        if (!faults.contains(fault)) {
          faults.add(steps ? '$fault, after its steps' : fault);
        }
      }
      await alone.end();
    } on StepFault catch (fault) {
      faults.add(fault.reason);
    }
  }
  return faults;
}

class Alone {
  Alone._(this.tester, this.example, CaseContract contract)
    : stage = Stage(tester) {
    _steps = Steps(stage, contract: contract, set: _set);
  }

  final WidgetTester tester;
  final GalleryExample example;
  final Stage stage;
  late final Steps _steps;

  /// Shows [example] in its window, before its steps. All motion has ended, unless the example moves for
  /// ever.
  static Future<Alone> show(
    WidgetTester tester,
    GalleryExample example, {
    CaseContract? contract,
    PmMode mode = PmMode.light,
    double textScale = 1,
    double scale = 1,
  }) async {
    final window = example.window ?? phone;
    tester.view
      ..devicePixelRatio = scale
      ..physicalSize = window * scale;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    // The caret of a text field would blink for ever.
    EditableText.debugDeterministicCursor = true;
    addTearDown(() => EditableText.debugDeterministicCursor = false);

    _fillClipboard(tester);

    final alone = Alone._(tester, example, contract ?? noContract);
    await tester.pumpWidget(
      RepaintBoundary(
        // Nothing of the example before stays.
        key: UniqueKey(),
        child: GalleryApp(
          choices: Choices(mode: mode),
          onGenerateRoute: (settings) => PageRouteBuilder<void>(
            settings: settings,
            transitionDuration: Duration.zero,
            pageBuilder: (_, _, _) => PageColumn([ExampleInRoom(example)]),
          ),
        ),
      ),
    );
    await alone.stage.draw();
    await alone._settle();
    return alone;
  }

  /// There is a text in the clipboard. In a test the system would never answer whether there is one, and the
  /// toolbar of a text field waits for that. Every other question goes where it went before.
  static void _fillClipboard(WidgetTester tester) {
    final messenger = tester.binding.defaultBinaryMessenger;
    final MethodChannel(:name, :codec) = SystemChannels.platform;
    messenger.setMockMessageHandler(
      name,
      (message) async => switch (codec.decodeMethodCall(message).method) {
        'Clipboard.hasStrings' => codec.encodeSuccessEnvelope({'value': true}),
        _ => messenger.delegate.send(name, message),
      },
    );
    addTearDown(() => messenger.setMockMessageHandler(name, null));
  }

  /// Takes the steps of the example and lets its motion end. A part that the last step holds down
  /// stays down, unless it is to [letGo].
  Future<void> takeSteps({bool letGo = false}) async {
    for (final (index, step) in example.steps.indexed) {
      final isLast = index == example.steps.length - 1;
      await _steps.take(step, keep: isLast && !letGo);
    }
    await _settle();
  }

  /// Makes the window as high as the page, so that nobody has to scroll to a piece of it.
  Future<void> growToFit() async {
    final page = tester.state<ScrollableState>(
      find
          .descendant(
            of: find.byType(PageColumn),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    final hidden = page.position.maxScrollExtent;
    if (hidden == 0) return;
    tester.view.physicalSize += Offset(
      0,
      hidden * tester.view.devicePixelRatio,
    );
    await stage.draw();
    await _settle();
  }

  /// Lets go of what the steps hold and takes the example away.
  Future<void> end() async {
    await _steps.end();
    await tester.pumpWidget(const SizedBox.shrink());
  }

  /// One that moves for ever is looked at where its movement starts.
  Future<void> _settle() async {
    if (!example.moves) await stage.settle();
  }

  void _set(Json options) {
    final mounted = find.byType(Mounted, skipOffstage: false);
    if (mounted.evaluate().isEmpty) {
      throw const StepFault(
        'the first example of a page is written by hand, so no step sets its options',
      );
    }
    tester.state<MountedState>(mounted.first).set(options);
  }
}
