import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import '../behavior/presence.dart';
import 'look.dart';

/// A [Presence] with a clock. It tells its listeners in each frame in which something of it has moved, and
/// schedules none at rest.
///
/// A widget makes it once, sets [reduced] from `PmTheme.of(context)`, and disposes it.
class MovingPresence extends ChangeNotifier {
  MovingPresence(TickerProvider vsync, Map<Object, PresenceMove> moves)
    : _presence = Presence(moves) {
    _ticker = vsync.createTicker(_tick);
  }

  final Presence _presence;
  late final Ticker _ticker;
  var _ms = 0.0;

  PresenceState get state => _presence.state;

  /// Whether it is on the screen because the application wants it there, and not on its way out.
  bool get isIn =>
      state == PresenceState.entering || state == PresenceState.open;

  /// Where the move of this name is, or null when the panel has none.
  double? valueOf(Object name) => _presence.valueOf(name);

  set reduced(bool value) => _change(() => _presence.reduced = value);

  void enter() => _change(() => _presence.enter(_ms));

  void leave() => _change(() => _presence.leave(_ms));

  /// Is at its end at once, where no frame would move it.
  void finish() => _change(_presence.finish);

  void _change(VoidCallback change) {
    if (!_ticker.isActive) _ms = 0;
    change();
    if (_presence.isMoving && !_ticker.isActive) {
      _ticker.start();
    } else if (!_presence.isMoving) {
      _ticker.stop();
    }
  }

  void _tick(Duration elapsed) {
    _ms = elapsed.inMicroseconds / 1000;
    _presence.advance(_ms);
    if (!_presence.isMoving) _ticker.stop();
    notifyListeners();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }
}

/// The two movements of a contract for one thing of a panel, when it [opens] and when it [closes].
PresenceMove presenceMove(LookMotion opens, LookMotion closes) => PresenceMove(
  before: opens.from!,
  there: opens.to!,
  after: closes.to!,
  enters: opens.transition!,
  leaves: closes.transition!,
  jumps: opens.reduced == LookReduced.jump,
);
