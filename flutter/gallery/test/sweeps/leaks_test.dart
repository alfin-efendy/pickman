// The sweep for leaks, proven with trial pages that each leave one thing behind.

import 'dart:async';

import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/mounts.g.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'leaks.dart';
import 'trial_page.dart';

class _Observer with WidgetsBindingObserver {}

final _observer = _Observer();

/// Stands for all that lives as long as the application.
final _application = ChangeNotifier();

/// A Popover that calls [opened] each time that it opens, and what that gives back when it closes.
class _Opening extends StatefulWidget {
  const _Opening(this.open, this.opened);

  final bool open;
  final VoidCallback Function(_OpeningState state) opened;

  @override
  State<_Opening> createState() => _OpeningState();
}

class _OpeningState extends State<_Opening> with TickerProviderStateMixin {
  VoidCallback? _close;
  late var _open = widget.open;

  void _follow() {
    if (_open == (_close != null)) return;
    if (_open) {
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
    _open = widget.open;
    _follow();
  }

  @override
  void dispose() {
    _close?.call();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => popover(
    open: _open,
    onOpenChange: (open) => setState(() {
      _open = open;
      _follow();
    }),
  );
}

Widget popover({bool? open, ValueChanged<bool>? onOpenChange}) => PmPopover(
  open: open,
  onOpenChange: onOpenChange,
  trigger: const PmButton(label: 'Open'),
  label: 'Panel',
  content: const SizedBox.square(dimension: 48),
);

/// Is heard by whoever registers it, again and again.
void _hear() {}

// A test file, whose names nothing imports: the private type reaches nobody.
// ignore: library_private_types_in_public_api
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

  testWidgets('finds one that is the same each time', (tester) async {
    final host = ChangeNotifier();
    addTearDown(host.dispose);
    final mount = opening((_) {
      host.addListener(_hear);
      return () {};
    });
    expect(await sweep(tester, mount), [
      '40 openings leave 40 listeners or other closures in a list',
    ]);
  });

  testWidgets('finds an observer of the application that is the same each '
      'time', (tester) async {
    var added = 0;
    final mount = opening((_) {
      WidgetsBinding.instance.addObserver(_observer);
      added++;
      return () {};
    });
    expect(await sweep(tester, mount), [
      '40 openings leave 40 objects of the class _Observer in a list',
    ]);
    for (; added > 0; added--) {
      WidgetsBinding.instance.removeObserver(_observer);
    }
  });

  testWidgets('finds one that only every fifth opening leaves', (tester) async {
    var time = 0;
    final host = ChangeNotifier();
    addTearDown(host.dispose);
    final mount = opening((state) {
      final listener = state.hear;
      host.addListener(listener);
      return () {
        if (time++ % 5 != 0) host.removeListener(listener);
      };
    });
    expect(await sweep(tester, mount), [
      '40 openings leave 8 listeners or other closures behind',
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
    final panel = opening((_) {
      opened++;
      return () {};
    });
    Widget mount(Json options, Emit emit) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          panel(options, emit),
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

  testWidgets('finds an example that opens no panel', (tester) async {
    expect(await sweep(tester, (_, _) => const SizedBox.shrink()), [
      'no panel is there after `open` is yes',
    ]);
    expect(await sweep(tester, (_, _) => popover(open: false)), [
      'no panel is there after `open` is yes',
    ]);
  });

  testWidgets('finds a panel that is there from the start', (tester) async {
    expect(await sweep(tester, (_, _) => popover(open: true)), [
      'a panel is there after `open` is no',
    ]);
  });

  testWidgets('finds a panel that Escape does not close', (tester) async {
    expect(
      await sweep(
        tester,
        (options, _) => popover(open: options['open'] == true),
      ),
      ['a panel is there after Escape'],
    );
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
