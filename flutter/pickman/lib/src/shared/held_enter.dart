/// Whether an Enter that comes to a text field is a new one, or only the key that is still held down.
library;

import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// A text field hears of its Enter from the system, as an action that says nothing of a key. The key itself comes
/// to the framework before that, each time that the system sends it, and the Enter of a keyboard on the screen comes
/// without one. So this listens to the key: from the moment that it goes down, one action counts, and none that
/// comes until it is let go.
///
/// It is one for the application, because a held key goes on in the field that gets the focus meanwhile.
abstract final class HeldEnter {
  /// Of each field of one line, whether it has the focus.
  static final _fields = <ValueGetter<bool>>{};

  static AppLifecycleListener? _window;

  static var _isHeld = false;

  /// Whether the action for the key that went down is still to come.
  static var _isNew = false;

  /// How many times the key has come again without its action.
  static var _open = 0;

  static final _keys = {
    LogicalKeyboardKey.enter,
    LogicalKeyboardKey.numpadEnter,
  };

  /// Listens as long as there is a field.
  static void watch(ValueGetter<bool> hasFocus) {
    if (_fields.isEmpty) {
      HardwareKeyboard.instance.addHandler(_onKey);
      // Nobody hears that the key is let go while the window is away.
      _window = AppLifecycleListener(onStateChange: (_) => _forget());
    }
    _fields.add(hasFocus);
  }

  static void unwatch(ValueGetter<bool> hasFocus) {
    if (!_fields.remove(hasFocus) || _fields.isNotEmpty) return;
    HardwareKeyboard.instance.removeHandler(_onKey);
    _window?.dispose();
    _window = null;
    _forget();
  }

  /// Whether the Enter that has come to a field now counts. It asks once for each.
  static bool takes() {
    final counts = !_isHeld || _isNew;
    _isNew = false;
    if (counts || _open == 0) return counts;
    _open--;
    if (_open == 0 && _isLetGo) _forget();
    return false;
  }

  /// The key is up, and some actions for it are still on their way: the system sends them as fast as the
  /// framework answers.
  static var _isLetGo = false;

  static void _forget() {
    _isHeld = _isNew = _isLetGo = false;
    _open = 0;
  }

  static bool _onKey(KeyEvent event) {
    if (!_keys.contains(event.logicalKey)) return false;
    switch (event) {
      case KeyDownEvent():
        _forget();
        _isHeld = true;
        // One that went down elsewhere, such as on a Button, is none of a field.
        _isNew = _fields.any((hasFocus) => hasFocus());
      case KeyRepeatEvent():
        _isHeld = true;
        _isNew = false;
        _open++;
      case KeyUpEvent():
        if (_open == 0) {
          // The action for a short press may be on its way too, and counts.
          _forget();
        } else {
          _isLetGo = true;
          _afterFrame(() => _afterFrame(_end));
        }
    }
    return false;
  }

  /// No field was asked for the actions that are missing.
  static void _end() {
    if (_isLetGo) _forget();
  }

  static void _afterFrame(VoidCallback run) => SchedulerBinding.instance
    ..addPostFrameCallback((_) => run())
    ..ensureVisualUpdate();
}
