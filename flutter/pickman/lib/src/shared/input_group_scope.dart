/// How an Input and the Input Group around it speak with each other.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'look.dart';

/// What the Input in an Input Group tells the group, and what the group asks of it. The group makes one,
/// gives it to its frame and puts it around the Input with an [InputGroupScope].
///
/// It tells its listeners after the frame in which the Input was built, so that they may build again.
/// What only draws listens to [states] instead, which changes while the Input is built.
class GroupedInput extends ChangeNotifier {
  /// Focus, error and disabled, as far as they hold. Null while no Input stands in the group.
  ValueListenable<Set<LookState>?> get states => _states;
  final _states = ValueNotifier<Set<LookState>?>(null);

  /// The same as [isDisabled], which also changes while the Input is built. It shuts the Buttons of the
  /// group at once.
  ValueListenable<bool> get isShut => _isShut;
  final _isShut = ValueNotifier(false);

  Object? _input;
  VoidCallback? _takeCaret;
  var _isDisposed = false;

  /// The Input that a press on the group leads to now. Null without one, and while it is disabled.
  Object? get target => isDisabled ? null : _input;

  bool get hasFocus => _holds(LookState.focus);

  /// Whether the Input has an error of its own or from the Field.
  bool get hasError => _holds(LookState.error);

  /// Whether the Input is disabled by itself or by the Field.
  bool get isDisabled => _holds(LookState.disabled);

  bool _holds(LookState state) => _states.value?.contains(state) ?? false;

  /// Gives the Input the focus with the caret, as a press on a text or an icon of the group does. What was
  /// selected is so no more. A disabled Input takes neither.
  void takeCaret() => _takeCaret?.call();

  /// For the Input: what holds of it now.
  void tell(
    Object input,
    Set<LookState> states, {
    required VoidCallback takeCaret,
  }) {
    // Another one may be built before the old one goes. Then the old one has gone now.
    if (_input != null && _input != input) _set(null);
    _input = input;
    _takeCaret = takeCaret;
    _set(states);
  }

  /// For the Input: it goes away.
  void leave(Object input) {
    if (_input != input) return;
    _input = _takeCaret = null;
    _set(null);
  }

  void _set(Set<LookState>? states) {
    final before = _states.value;
    if (setEquals(states, before)) return;
    _states.value = states;
    _isShut.value = isDisabled;
    // That an Input is there and nothing holds of it is no news.
    if (setEquals(states ?? const {}, before ?? const {})) return;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) {
        if (!_isDisposed) notifyListeners();
      })
      ..ensureVisualUpdate();
  }

  @override
  void dispose() {
    _isDisposed = true;
    _states.dispose();
    _isShut.dispose();
    super.dispose();
  }
}

/// Tells an Input that an Input Group stands around it. The Input then draws no frame and no padding, does
/// not move at an error and does not dim itself: the group does all of it, with what [input] says.
///
/// One without an [input] is as none. A panel puts it around its content, so that an Input in there is one of
/// its own.
class InputGroupScope extends InheritedWidget {
  const InputGroupScope({
    super.key,
    required GroupedInput this.input,
    this.texts,
    required super.child,
  });

  const InputGroupScope.none({super.key, required super.child})
    : input = null,
      texts = null;

  final GroupedInput? input;

  /// What the group shows before and behind the text of the Input, which is announced with it.
  final String? texts;

  /// The one around [context], or null without an Input Group.
  static GroupedInput? of(BuildContext context) => _around(context)?.input;

  /// The [texts] of the group around [context].
  static String? textsAround(BuildContext context) => _around(context)?.texts;

  static InputGroupScope? _around(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<InputGroupScope>();

  @override
  bool updateShouldNotify(InputGroupScope before) =>
      input != before.input || texts != before.texts;
}
