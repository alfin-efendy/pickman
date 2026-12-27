import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../tokens/tokens.dart';

/// What a [MovingValue] changes. Reduced motion asks for it.
enum MovingKind {
  /// A position, a size or a scale. Under reduced motion it jumps to its end.
  place,

  /// An opacity or a colour. It keeps its motion.
  look,
}

/// A number that goes to its target on a spring or along a curve, and tells its listeners in each
/// frame. A new target takes over from where the number is and from its speed. At rest it schedules
/// no frame.
///
/// A widget makes it once, sets [reduced] from `PmTheme.of(context)` where it draws, and disposes it.
class MovingValue extends ChangeNotifier implements ValueListenable<double> {
  MovingValue(TickerProvider vsync, double start, this.kind)
    : _state = _restingAt(start),
      _target = start {
    _ticker = vsync.createTicker(_tick);
  }

  final MovingKind kind;

  late final Ticker _ticker;
  PmMotionState _state;
  double _target;

  /// The movement on its way, and when it began on the clock of the ticker.
  PmTransition? _transition;
  late PmMotionStart _start;
  Duration _startedAt = Duration.zero;
  Duration _now = Duration.zero;

  @override
  double get value => _state.position;

  bool get isMoving => _transition != null;

  /// Whether motion is reduced. When that begins on the way, a [MovingKind.place] jumps to its end.
  bool get reduced => _reduced;
  bool _reduced = false;
  set reduced(bool value) {
    _reduced = value;
    if (_jumps && isMoving) jump(_target);
  }

  bool get _jumps => _reduced && kind == MovingKind.place;

  /// Sends the number on. The target it already has changes nothing, so that a widget may call this
  /// each time it is built.
  void to(double target, PmTransition transition) {
    if (target == _target) return;
    if (_jumps) return jump(target);
    _target = target;
    _start = PmMotionStart(
      position: _state.position,
      target: target,
      speed: _state.speed,
    );
    _transition = transition;
    if (_ticker.isActive) {
      _startedAt = _now;
    } else {
      _startedAt = _now = Duration.zero;
      _ticker.start();
    }
  }

  /// Sets the number at once, and ends a movement.
  void jump(double target) {
    if (!isMoving && target == value) return;
    _target = target;
    _rest(_restingAt(target));
  }

  void _tick(Duration elapsed) {
    _now = elapsed;
    final ms = (elapsed - _startedAt).inMicroseconds / 1000;
    final state = transitionAt(_transition!, _start, ms);
    if (state.settled) return _rest(state);
    _state = state;
    notifyListeners();
  }

  void _rest(PmMotionState state) {
    _state = state;
    _transition = null;
    _ticker.stop();
    notifyListeners();
  }

  static PmMotionState _restingAt(double position) =>
      PmMotionState(position: position, speed: 0, settled: true);

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }
}

/// A colour that fades to the next one of the same theme. When the application changes `mode` or
/// `primary`, the new colour is there at once.
class MovingColor extends ChangeNotifier implements ValueListenable<Color> {
  MovingColor(TickerProvider vsync)
    : _share = MovingValue(vsync, 1, MovingKind.look) {
    _share.addListener(notifyListeners);
  }

  /// How far the way from [_from] to [_to] is done.
  final MovingValue _share;
  Color _from = const Color(0x00000000);
  Color _to = const Color(0x00000000);
  PmColors? _colors;

  @override
  Color get value => _mixed(_from, _to, _share.value);

  /// Fades to [target], a colour of [colors]. It jumps when [colors] are not those of the last call,
  /// because then the theme has changed, or this is the first colour. The target it already has
  /// changes nothing, so that a widget may call this each time it is built.
  void to(Color target, PmTransition transition, {required PmColors colors}) {
    if (!identical(colors, _colors)) {
      _colors = colors;
      _to = target;
      _share.jump(1);
      notifyListeners();
    } else if (target != _to) {
      _from = value;
      _to = target;
      _share
        ..jump(0)
        ..to(1, transition);
    }
  }

  @override
  void dispose() {
    _share.dispose();
    super.dispose();
  }
}

/// A colour on the way to another one, as CSS mixes them: each counts by how much of it can be seen.
/// So a colour that comes from nothing has no tint of the nothing.
Color _mixed(Color from, Color to, double share) {
  if (share == 0) return from;
  if (share == 1) return to;
  final alpha = from.a + (to.a - from.a) * share;
  if (alpha == 0) return to;
  final part = to.a * share / alpha;
  double mix(double one, double other) => one + (other - one) * part;
  return Color.from(
    alpha: alpha,
    red: mix(from.r, to.r),
    green: mix(from.g, to.g),
    blue: mix(from.b, to.b),
  );
}
