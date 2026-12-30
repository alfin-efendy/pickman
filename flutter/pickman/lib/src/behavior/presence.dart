/// Whether a panel is there, and how far its entrance or its exit is.
library;

import 'spring.dart';

/// What a panel does. It is drawn in all of these but [gone], and takes input only while it is [entering]
/// or [open].
enum PresenceState { entering, open, leaving, gone }

/// One thing of a panel that moves, such as its opacity: it comes from [before], rests at [there] while the
/// panel is open, and goes to [after] when it leaves.
class PresenceMove {
  const PresenceMove({
    required this.before,
    required this.there,
    required this.after,
    required this.enters,
    required this.leaves,
    this.jumps = true,
  });

  final double before;
  final double there;
  final double after;
  final PmTransition enters;
  final PmTransition leaves;

  /// Whether it is at its end at once under reduced motion, as a position, a size and a scale are. An
  /// opacity is not.
  final bool jumps;
}

/// A panel that comes and goes. It tells its [state] and, for each of its [moves], how far that is. When it
/// enters while it leaves, it turns round from where it is, and the other way round.
///
/// It has no clock: [enter], [leave] and [advance] are told the time, in milliseconds.
class Presence {
  Presence(this.moves) {
    _comeFromBefore();
  }

  /// By the names that [valueOf] is asked for.
  final Map<Object, PresenceMove> moves;

  final _now = <Object, PmMotionState>{};
  final _onTheWay = <Object, _Way>{};

  PresenceState get state => _state;
  PresenceState _state = PresenceState.gone;

  bool get isMoving => _onTheWay.isNotEmpty;

  /// Whether motion is reduced. When that begins on the way, all that [PresenceMove.jumps] is at its end.
  bool get reduced => _reduced;
  bool _reduced = false;
  set reduced(bool value) {
    _reduced = value;
    if (!value) return;
    for (final name in _onTheWay.keys.toList()) {
      if (moves[name]!.jumps) _arrive(name);
    }
    _settle();
  }

  /// Where a move is, or null when the panel has none of this name.
  double? valueOf(Object name) => _now[name]?.position;

  void enter(double ms) {
    if (_state case PresenceState.entering || PresenceState.open) return;
    if (_state == PresenceState.gone) _comeFromBefore();
    _state = PresenceState.entering;
    _go(ms, (move) => (move.there, move.enters));
  }

  void leave(double ms) {
    if (_state case PresenceState.leaving || PresenceState.gone) return;
    _state = PresenceState.leaving;
    _go(ms, (move) => (move.after, move.leaves));
  }

  void advance(double ms) {
    for (final MapEntry(key: name, value: way) in _onTheWay.entries.toList()) {
      final now = transitionAt(way.transition, way.start, ms - way.startedAt);
      _now[name] = now;
      if (now.settled) _onTheWay.remove(name);
    }
    _settle();
  }

  /// Is at its end at once.
  void finish() {
    _onTheWay.keys.toList().forEach(_arrive);
    _settle();
  }

  void _comeFromBefore() {
    for (final MapEntry(key: name, value: move) in moves.entries) {
      _now[name] = _restingAt(move.before);
    }
  }

  void _go(double ms, (double, PmTransition) Function(PresenceMove move) way) {
    for (final MapEntry(key: name, value: move) in moves.entries) {
      final (target, transition) = way(move);
      final now = _now[name]!;
      _onTheWay[name] = _Way(
        PmMotionStart(position: now.position, target: target, speed: now.speed),
        transition,
        ms,
      );
      if (_reduced && move.jumps) _arrive(name);
    }
    _settle();
  }

  void _arrive(Object name) =>
      _now[name] = _restingAt(_onTheWay.remove(name)!.start.target);

  void _settle() {
    if (isMoving) return;
    _state = switch (_state) {
      PresenceState.entering => PresenceState.open,
      PresenceState.leaving => PresenceState.gone,
      final rests => rests,
    };
  }

  static PmMotionState _restingAt(double position) =>
      PmMotionState(position: position, speed: 0, settled: true);
}

/// A move on its way, and when it began.
class _Way {
  _Way(this.start, this.transition, this.startedAt);

  final PmMotionStart start;
  final PmTransition transition;
  final double startedAt;
}
