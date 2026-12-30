/// Which panels are open, from the bottom to the top, and which one Escape, Back and a press outside close.
library;

import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// The kinds of panels, from the bottom to the top. One that opens stands above all of its own kind and
/// below all of a later one.
enum PanelKind {
  dialog,

  /// Any other panel with controls, such as a Popover or a menu.
  panel,
  tooltip,

  /// It goes by itself, so Escape, Back and a press outside close what lies under it.
  toast,
}

/// A panel as the [PanelStack] knows it.
abstract interface class StackedPanel {
  PanelKind get kind;

  /// Whether the rest of the page takes no input while it is open.
  bool get isModal;

  /// Whether a page or a dialog of the application lies over it. It then hears nothing.
  bool get isCovered;

  /// Whether the focus is in it, or in a panel that opened from inside it.
  bool get hasFocus;

  /// The user wants it closed.
  void askToClose();
}

/// The open panels of the application. One that leaves is no longer among them.
final panelStack = PanelStack();

class PanelStack with WidgetsBindingObserver {
  final _open = <StackedPanel>[];

  /// From the bottom to the top.
  List<StackedPanel> get panels => List.unmodifiable(_open);

  bool get hasModal => _open.any((panel) => panel.isModal);

  /// The one that Escape, Back and a press outside close, or null when there is none.
  StackedPanel? get top => _open
      .where((panel) => panel.kind != PanelKind.toast && !panel.isCovered)
      .lastOrNull;

  void add(StackedPanel panel) {
    if (_open.isEmpty) {
      FocusManager.instance.addEarlyKeyEventHandler(_onKeyElsewhere);
      WidgetsBinding.instance.addObserver(this);
    }
    final below = _open.lastIndexWhere(
      (other) => other.kind.index <= panel.kind.index,
    );
    _open.insert(below + 1, panel);
  }

  void remove(StackedPanel panel) {
    if (!_open.remove(panel) || _open.isNotEmpty) return;
    FocusManager.instance.removeEarlyKeyEventHandler(_onKeyElsewhere);
    WidgetsBinding.instance.removeObserver(this);
  }

  /// Escape closes the topmost panel. A panel hands every key that nothing inside it has taken to this.
  KeyEventResult onKey(KeyEvent event) {
    const escape = SingleActivator(LogicalKeyboardKey.escape);
    if (!escape.accepts(event, HardwareKeyboard.instance)) {
      return KeyEventResult.ignored;
    }
    final top = this.top;
    if (top == null) return KeyEventResult.ignored;
    // A key that is held down closes one.
    if (event is KeyDownEvent) top.askToClose();
    return KeyEventResult.handled;
  }

  /// While the focus is elsewhere, no panel hears the key. The page must not take it before.
  KeyEventResult _onKeyElsewhere(KeyEvent event) =>
      top?.hasFocus ?? true ? KeyEventResult.ignored : onKey(event);

  /// Whether Back has closed a panel in this frame. Each route around it hears of the same Back.
  var _wentBack = false;

  /// Back closes the topmost panel. Says whether there was one.
  bool goBack() {
    if (_wentBack) return true;
    final top = this.top;
    if (top == null) return false;
    _wentBack = true;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) => _wentBack = false)
      ..ensureVisualUpdate();
    top.askToClose();
    return true;
  }

  /// Comes here when no route has taken it, so for an application without a Navigator.
  @override
  Future<bool> didPopRoute() async => goBack();

  int? _taken;

  /// The pointer that went down now closes a panel, and means nothing to what lies under it.
  void take(int pointer) => _taken = pointer;

  bool hasTaken(int pointer) => pointer == _taken;
}
