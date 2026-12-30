/// What a finger or a mouse means that goes down while a panel is open.
library;

import 'dart:async';

import 'package:flutter/gestures.dart';

import 'panel_stack.dart';

/// The pointers that are down and that went down for a panel, each with that panel. So a press belongs to
/// one panel from its start to its end, whatever opens and closes meanwhile.
class PanelPresses {
  final _down = <int, _Press>{};

  /// Whether a panel has taken this pointer, by [within] or by [outside].
  bool isTaken(int pointer) => _down.containsKey(pointer);

  /// Whether this pointer only closes a panel.
  bool isOutside(int pointer) => _down[pointer] is _PressOutside;

  /// It went down in [panel] or on its trigger, and does there what it does anywhere.
  void within(StackedPanel panel, PointerDownEvent down) =>
      _add(_Press(panel, down.pointer));

  /// It went down outside of [panel], and calls [onPress] when it is a press. A mouse means it when it goes
  /// down. A finger means it when it lifts, wherever that is, because until then it may begin to scroll the
  /// page. Nothing else gets the press.
  void outside(
    StackedPanel panel,
    PointerDownEvent down, {
    required void Function(StackedPanel panel) onPress,
  }) => _add(_PressOutside(panel, down, onPress));

  void _add(_Press press) {
    _down[press.pointer] = press;
    press.start(() => _down.remove(press.pointer));
  }

  /// Ends the presses of each panel that [leaves].
  void end(bool Function(StackedPanel panel) leaves) {
    for (final press in _down.values.toList()) {
      if (leaves(press.panel)) press.lose();
    }
  }
}

class _Press {
  _Press(this.panel, this.pointer);

  final StackedPanel panel;
  final int pointer;
  late final void Function() _onEnd;

  void start(void Function() onEnd) {
    _onEnd = onEnd;
    GestureBinding.instance.pointerRouter.addRoute(pointer, hear);
  }

  void hear(PointerEvent event) {
    if (event is! PointerUpEvent && event is! PointerCancelEvent) return;
    GestureBinding.instance.pointerRouter.removeRoute(pointer, hear);
    _onEnd();
  }

  /// Its panel leaves. Whoever heard the pointer go down hears that it is cancelled, and nothing more.
  void lose() => GestureBinding.instance.cancelPointer(pointer);
}

class _PressOutside extends _Press implements GestureArenaMember {
  _PressOutside(StackedPanel panel, this._down, this._onPress)
    : super(panel, _down.pointer);

  final PointerDownEvent _down;
  final void Function(StackedPanel panel) _onPress;

  late final GestureArenaEntry _entry;
  Timer? _timer;

  /// Whether its panel leaves, or something else has the pointer, such as a list that scrolls.
  var _isLost = false;

  bool get _isMouse => _down.kind == PointerDeviceKind.mouse;

  void _press() {
    _take();
    if (!_isLost) _onPress(panel);
  }

  void _take() => _entry.resolve(GestureDisposition.accepted);

  @override
  void start(void Function() onEnd) {
    super.start(onEnd);
    _entry = GestureBinding.instance.gestureArena.add(pointer, this);
    if (_isMouse) {
      _press();
    } else {
      // Before anything on the page takes it for a long press: that waits as long, and began later.
      _timer = Timer(kLongPressTimeout, _take);
    }
  }

  @override
  void hear(PointerEvent event) {
    if (event is PointerCancelEvent) {
      _entry.resolve(GestureDisposition.rejected);
      _timer?.cancel();
    } else if (event is PointerUpEvent) {
      _timer?.cancel();
      if (!_isMouse) _press();
    }
    super.hear(event);
  }

  /// It goes on without a meaning, so that the page does not take it for a press of its own either.
  @override
  void lose() => _isLost = true;

  @override
  void acceptGesture(int pointer) {}

  @override
  void rejectGesture(int pointer) => _isLost = true;
}
