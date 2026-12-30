// The sweep for leaks, proven with trial pages that each leave one thing behind.

import 'dart:async';

import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman_gallery/mounts.g.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'leaks.dart';
import 'trial_page.dart';

/// Stands for all that lives as long as the application.
final _application = ChangeNotifier();

/// Calls [opened] each time that it opens, and what that gives back when it closes.
class _Opening extends StatefulWidget {
  const _Opening(this.open, this.opened);

  final bool open;
  final VoidCallback Function(_OpeningState state) opened;

  @override
  State<_Opening> createState() => _OpeningState();
}

class _OpeningState extends State<_Opening> with TickerProviderStateMixin {
  VoidCallback? _close;

  void _follow() {
    if (widget.open == (_close != null)) return;
    if (widget.open) {
      _close = widget.opened(this);
    } else {
      _close!();
      _close = null;
    }
  }

  void hear() {}

  @override
  void initState() {
    super.initState();
    _follow();
  }

  @override
  void didUpdateWidget(_Opening before) {
    super.didUpdateWidget(before);
    _follow();
  }

  @override
  void dispose() {
    _close?.call();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      widget.open ? const Text('open') : const SizedBox.shrink();
}

Mount opening(VoidCallback Function(_OpeningState state) opened) =>
    (options, _) => _Opening(options['open'] == true, opened);

void main() {
  Future<List<String>> sweep(WidgetTester tester, Mount mount) =>
      leaksOf(tester, exampleOf(mount), contract: trial, openings: 40);

  testWidgets('finds a listener', (tester) async {
    final mount = opening((state) {
      _application.addListener(state.hear);
      return () {};
    });
    expect(await sweep(tester, mount), [
      '40 openings leave 40 listeners or other closures behind',
    ]);
  });

  testWidgets('finds one that only every other opening leaves', (tester) async {
    var time = 0;
    final mount = opening((state) {
      final listener = state.hear;
      _application.addListener(listener);
      return () {
        if (time++ % 2 == 0) _application.removeListener(listener);
      };
    });
    expect(await sweep(tester, mount), [
      '40 openings leave 20 listeners or other closures behind',
    ]);
  });

  testWidgets('finds a timer', (tester) async {
    final timers = <Timer>[];
    final mount = opening((_) {
      timers.add(Timer(const Duration(hours: 1), () {}));
      return () {};
    });
    expect(
      await sweep(tester, mount),
      contains('40 openings leave 40 timers behind'),
    );
    // So that the test itself ends without one.
    for (final timer in timers) {
      timer.cancel();
    }
  });

  testWidgets('finds an element', (tester) async {
    var opened = 0;
    Widget mount(Json options, Emit _) {
      if (options['open'] == true) opened++;
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var panel = 0; panel < opened; panel++) const SizedBox.shrink(),
        ],
      );
    }

    expect(await sweep(tester, mount), contains(startsWith('there are ')));
  });

  testWidgets('finds a frame that is still asked for', (tester) async {
    final tickers = <Ticker>[];
    final mount = opening((state) {
      tickers.add(state.createTicker((_) {})..start());
      return () {};
    });
    expect(await sweep(tester, mount), ['it still asks for frames after 10 s']);
    for (final ticker in tickers) {
      ticker.dispose();
    }
    tester.takeException();
  });

  testWidgets('leaves alone what takes all of it back', (tester) async {
    final mount = opening((state) {
      final listener = state.hear;
      _application.addListener(listener);
      final timer = Timer(const Duration(hours: 1), () {});
      final ticker = state.createTicker((_) {})..start();
      final end = Timer(const Duration(milliseconds: 100), ticker.stop);
      return () {
        _application.removeListener(listener);
        timer.cancel();
        end.cancel();
        ticker.dispose();
      };
    });
    expect(await sweep(tester, mount), isEmpty);
  });

  test('opens only what has the option `open` here', () {
    CaseContract having(Json options) =>
        CaseContract({...trial.json, 'options': options});
    expect(opens(trial), isFalse);
    expect(opens(having({'open': const <String, Object?>{}})), isTrue);
    expect(
      opens(
        having({
          'open': const <String, Object?>{
            'only': ['web'],
          },
        }),
      ),
      isFalse,
    );
  });
}
