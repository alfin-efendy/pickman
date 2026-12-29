import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../behavior/curve.dart';
import '../tokens/value.dart';

/// A number that goes through [values] again and again, once in each [duration]. [curve] runs once
/// between two of them. It begins as soon as it is made, and moves until it is disposed.
///
/// A widget sets [reduced] from `PmTheme.of(context)` where it draws.
class LoopingValue extends ChangeNotifier implements ValueListenable<double> {
  LoopingValue(
    TickerProvider vsync,
    this.values,
    this.duration,
    this.curve, {
    this.keep = false,
  }) : assert(values.length > 1, 'a loop needs two values or more'),
       assert(duration > Duration.zero, 'a loop needs time'),
       _value = values.first {
    _ticker = vsync.createTicker(_tick)..start();
    assert(_all.add(this));
  }

  final List<double> values;
  final Duration duration;
  final PmCubic curve;

  /// Whether it goes on under reduced motion, as the pulse of a Spinner does.
  final bool keep;

  late final Ticker _ticker;

  /// How many loops move now, in debug builds. Whoever waits for motion to end leaves them aside.
  @visibleForTesting
  static int get moving => _all.where((loop) => loop._ticker.isTicking).length;

  /// Every loop that is not disposed. Empty in release builds.
  static final Set<LoopingValue> _all = {};

  @override
  double get value => _value;
  double _value;

  /// Whether motion is reduced. It then rests at the last value, unless [keep] is set.
  bool get reduced => _reduced;
  bool _reduced = false;
  set reduced(bool value) {
    if (value == _reduced) return;
    _reduced = value;
    if (keep) return;
    if (value) {
      _ticker.stop();
      _value = values.last;
    } else {
      _value = values.first;
      _ticker.start();
    }
    notifyListeners();
  }

  void _tick(Duration elapsed) {
    final inRound = elapsed.inMicroseconds % duration.inMicroseconds;
    final way = inRound / duration.inMicroseconds * (values.length - 1);
    final index = way.floor();
    final from = values[index];
    _value = from + (values[index + 1] - from) * curveAt(curve, way - index);
    notifyListeners();
  }

  @override
  void dispose() {
    assert(_all.remove(this));
    _ticker.dispose();
    super.dispose();
  }
}
