// Runs one case of a contract: it mounts the component with the options of the case, takes the steps,
// lets all motion end and compares.

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/mounted.dart';
import 'package:pickman_gallery/mounts.g.dart';

import 'contract.dart';
import 'expectations.dart';
import 'stage.dart';
import 'steps.dart';

/// The window of a case that names none, in Flutter.
const _phone = Size(390, 812);

/// Every key of a case.
const _keys = {
  'it',
  'with',
  'fixture',
  'window',
  'motion',
  'textScale',
  'do',
  'expect',
  'only',
};

/// Runs [one] of the cases of [contract] on [component], and gives back what differs from what it
/// expects, one line for each difference. An empty list says that it has passed.
///
/// It works under the binding of `flutter test`, whose clock stands still between the frames, and
/// under the one of `integration_test`, where time is real.
Future<List<String>> runCase(
  WidgetTester tester, {
  required CaseContract contract,
  required MountedComponent component,
  required Json one,
}) async {
  // `flutter test` finds a timer that is left behind only after the test, too late for the record.
  final timers = <Timer>[];
  Timer keep(Timer timer) {
    timers.add(timer);
    return timer;
  }

  final faults = await runZoned(
    () => _run(tester, contract, component, one),
    zoneSpecification: ZoneSpecification(
      createTimer: (_, parent, zone, time, run) =>
          keep(parent.createTimer(zone, time, run)),
      createPeriodicTimer: (_, parent, zone, time, run) =>
          keep(parent.createPeriodicTimer(zone, time, run)),
    ),
  );
  return [
    ...faults,
    if (timers.any((timer) => timer.isActive))
      'a timer still runs when it has been taken away',
  ];
}

Future<List<String>> _run(
  WidgetTester tester,
  CaseContract contract,
  MountedComponent component,
  Json one,
) async {
  final mount = switch (one['fixture']) {
    final String fixture => component.fixtures[fixture],
    _ => component.mount,
  };
  if (mount == null) {
    final name = contract.name;
    return [
      switch (one['fixture']) {
        null => '$name needs a content, so this case needs a fixture',
        final fixture => '$name has no fixture $fixture',
      },
    ];
  }

  final semantics = tester.ensureSemantics();
  final window = switch (one['window']) {
    {'width': final num width, 'height': final num height} => Size(
      width.toDouble(),
      height.toDouble(),
    ),
    _ => _phone,
  };
  await tester.binding.setSurfaceSize(window);
  addTearDown(() => tester.binding.setSurfaceSize(null));
  // On a device the keyboard of the system would take the letters.
  if (!tester.testTextInput.isRegistered) {
    tester.testTextInput.register();
    addTearDown(tester.testTextInput.unregister);
  }

  // Nothing stands behind the component. There Tab leaves the page, as in a browser, and does not come
  // back to the control that it leaves.
  final page = FocusScopeNode(
    traversalEdgeBehavior: TraversalEdgeBehavior.leaveFlutterView,
  );
  addTearDown(page.dispose);

  final events = <List<Object?>>[];
  final stage = Stage(tester);
  final mounted = GlobalKey<MountedState>();
  final steps = Steps(
    stage,
    contract: contract,
    set: (options) => mounted.currentState!.set(options),
  );
  final faults = [
    for (final key in one.keys)
      if (!_keys.contains(key))
        'the runner does not know the key $key of a case',
  ];
  try {
    await tester.pumpWidget(
      _Page(
        // Nothing of the case before stays.
        key: UniqueKey(),
        focus: page,
        window: window,
        textScale: (one['textScale'] as num? ?? 1).toDouble(),
        reduced: one['motion'] == 'reduced',
        child: Mounted(
          key: mounted,
          mount: mount,
          options: one['with'] as Json? ?? const {},
          changes: contract.changes,
          onEvent: (event, [value]) => events.add([
            event,
            if (contract.withValue.contains(event.split('.').last)) value,
          ]),
        ),
      ),
    );
    stage.listen(atStart: true);
    await stage.draw();
    for (final step in (one['do']! as List<Object?>).cast<Json>()) {
      await steps.take(step);
    }
    await stage.settle();
    faults.addAll(
      compare(one['expect']! as Json, (
        contract: contract,
        options: mounted.currentState?.options ?? const {},
        events: events,
        stage: stage,
      )),
    );
  } on StepFault catch (fault) {
    faults.add(fault.reason);
  } catch (error) {
    faults.add('it breaks down: ${_line(error)}');
  }
  await steps.end();
  final broken = tester.takeException();
  // A component also has to go without a fault.
  await tester.pumpWidget(const SizedBox.shrink(), duration: Duration.zero);
  final brokenAtEnd = tester.takeException();
  semantics.dispose();
  return [
    // What broke explains the rest, so it comes first.
    if (broken != null) 'it breaks down: ${_line(broken)}',
    if (brokenAtEnd != null)
      'it breaks down when it is taken away: ${_line(brokenAtEnd)}',
    ...faults,
  ];
}

String _line(Object error) =>
    '$error'.trim().replaceAll(RegExp(r'\s*\n\s*'), ' ');

/// An application with nothing but the component, in the middle of a page.
class _Page extends StatelessWidget {
  const _Page({
    super.key,
    required this.focus,
    required this.window,
    required this.textScale,
    required this.reduced,
    required this.child,
  });

  final FocusScopeNode focus;
  final Size window;
  final double textScale;
  final bool reduced;
  final Widget child;

  @override
  Widget build(BuildContext context) => MediaQuery(
    // The settings of the device do not count.
    data: MediaQueryData.fromView(View.of(context)).copyWith(
      size: window,
      textScaler: TextScaler.linear(textScale),
      platformBrightness: Brightness.light,
      disableAnimations: false,
      reduceMotion: false,
    ),
    child: PmTheme(
      motion: reduced ? PmMotionSetting.reduced : PmMotionSetting.system,
      child: Builder(
        builder: (context) {
          final theme = PmTheme.of(context);
          return WidgetsApp(
            color: theme.colors.background,
            textStyle: theme.text.body.copyWith(color: theme.colors.foreground),
            debugShowCheckedModeBanner: false,
            onGenerateRoute: (settings) => PageRouteBuilder<void>(
              settings: settings,
              transitionDuration: Duration.zero,
              pageBuilder: (_, _, _) => FocusScope(
                node: focus,
                autofocus: true,
                child: Center(child: child),
              ),
            ),
          );
        },
      ),
    ),
  );
}
