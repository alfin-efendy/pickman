/// Keeps the repeats of an Enter that is held down from a text field of one line.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Takes each repeat of Enter for the text field with [focusNode], so that a held one submits once.
///
/// A field hears of its Enter from the system, as an action that says nothing of a key. But each engine asks the
/// framework about the key before that, and leaves the action out when somebody here has taken it. The first press
/// goes its way, and so does every Enter of a keyboard on the screen, which comes without a key. A Button or
/// another field may have had the key when it went down: what comes here is a repeat all the same.
///
/// The shortcuts that stand around the field get the key first. In a browser this changes nothing: Flutter asks
/// for the action there whatever becomes of the key.
class EnterRepeats extends StatefulWidget {
  const EnterRepeats({
    super.key,
    required this.focusNode,
    required this.belongsToWord,
    required this.child,
  });

  final FocusNode focusNode;

  /// Whether the Enter goes to a word that an input method composes in the field, and submits nothing.
  final ValueGetter<bool> belongsToWord;

  final Widget child;

  @override
  State<EnterRepeats> createState() => _EnterRepeatsState();
}

class _EnterRepeatsState extends State<EnterRepeats>
    with WidgetsBindingObserver {
  static final _keys = {
    LogicalKeyboardKey.enter,
    LogicalKeyboardKey.numpadEnter,
  };

  @override
  void initState() {
    super.initState();
    FocusManager.instance.addLateKeyEventHandler(_onKey);
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    FocusManager.instance.removeLateKeyEventHandler(_onKey);
    WidgetsBinding.instance.removeObserver(this);
    HardwareKeyboard.instance.removeHandler(_hearFirst);
    super.dispose();
  }

  KeyEventResult _onKey(KeyEvent event) {
    final isRepeat =
        event is KeyRepeatEvent &&
        _keys.contains(event.logicalKey) &&
        !identical(event, _first);
    return isRepeat && widget.focusNode.hasFocus && !widget.belongsToWord()
        ? KeyEventResult.handled
        : KeyEventResult.ignored;
  }

  /// Each Enter that was down when the window went away may have lost its own release.
  Set<LogicalKeyboardKey> _waiting = const {};
  KeyEvent? _first;

  /// On Linux nobody hears that a key is let go while the window is away, and Flutter then calls the next press of
  /// it a repeat. The other systems say themselves what is one. So the first one goes through, because a press
  /// that is lost is worse than one too many.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (defaultTargetPlatform != TargetPlatform.linux ||
        state == AppLifecycleState.resumed) {
      return;
    }
    final keyboard = HardwareKeyboard.instance;
    keyboard.removeHandler(_hearFirst);
    _waiting = _keys.intersection(keyboard.logicalKeysPressed);
    if (_waiting.isNotEmpty) keyboard.addHandler(_hearFirst);
  }

  bool _hearFirst(KeyEvent event) {
    if (_waiting.remove(event.logicalKey)) {
      _first = event;
      if (_waiting.isEmpty) HardwareKeyboard.instance.removeHandler(_hearFirst);
    }
    return false;
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
