/// Which panels are open, from the bottom to the top, and which one Escape, Back and a press outside close.
library;

import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'panel_presses.dart';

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

  /// Whether a press outside closes it.
  bool get closesOutside;

  /// Whether a page or a dialog of the application lies over it. It then hears nothing.
  bool get isCovered;

  /// Whether the focus is in it, or in a panel that opened from inside it.
  bool get hasFocus;

  /// The panel that it stands in, or null for one of the page.
  StackedPanel? get outer;

  /// Whether this focus node is that of a control which opens and closes it.
  bool isTrigger(FocusNode control);

  /// The user wants it closed.
  void askToClose();

  /// Draws itself above everything that has opened since it did.
  void rise();
}

/// The open panels of the application. One that begins to leave is no longer among them, and neither is any
/// panel that stands in it. What went down in one of them then presses nothing there any more.
///
/// It tells its listeners after the frame in which a panel came or went, so that they may build then. That is
/// how a toast learns that a modal panel is there.
final panelStack = PanelStack();

class PanelStack extends ChangeNotifier with WidgetsBindingObserver {
  final _open = <StackedPanel>[];

  /// From the bottom to the top.
  List<StackedPanel> get panels => List.unmodifiable(_open.where(_isIn));

  /// A panel leaves with the one that it stands in, which may be some moments ahead.
  bool _isIn(StackedPanel panel) =>
      _open.contains(panel) && (panel.outer == null || _isIn(panel.outer!));

  bool get hasModal => panels.any((panel) => panel.isModal);

  /// The one that Escape and Back close, or null when there is none.
  StackedPanel? get top => panels
      .where((panel) => panel.kind != PanelKind.toast && !panel.isCovered)
      .lastOrNull;

  /// The one that a press outside closes, or null when there is none. One that such a press does not close
  /// lets it through to those below, unless it is modal.
  StackedPanel? get topForPress {
    for (final panel in panels.reversed) {
      if (panel.isCovered || panel.kind == PanelKind.toast) continue;
      if (panel.closesOutside) return panel;
      if (panel.isModal) break;
    }
    return null;
  }

  /// What Back does before it closes a panel. The last one has the next Back.
  final _beforePanels = <VoidCallback>[];

  /// What is no panel but goes with Back too, such as the handles of a text field, has the next Back until
  /// [leaveBack].
  void takeBack(VoidCallback onBack) {
    _beforePanels.add(onBack);
    _hearBack();
  }

  void leaveBack(VoidCallback onBack) {
    _beforePanels.remove(onBack);
    _hearBack();
  }

  /// Whether Back does something here.
  bool get wantsBack => _beforePanels.isNotEmpty || top != null;

  var _hearsBack = false;

  void _hearBack() {
    final hears = _open.isNotEmpty || _beforePanels.isNotEmpty;
    if (hears == _hearsBack) return;
    _hearsBack = hears;
    hears
        ? WidgetsBinding.instance.addObserver(this)
        : WidgetsBinding.instance.removeObserver(this);
  }

  void add(StackedPanel panel) {
    if (_open.isEmpty) {
      FocusManager.instance.addEarlyKeyEventHandler(_onKeyElsewhere);
    }
    final below = _open.lastIndexWhere(
      (other) => other.kind.index <= panel.kind.index,
    );
    _open.insert(below + 1, panel);
    _hearBack();
    // On the screen, what opens last would lie above them.
    _open.skip(below + 2).toList().forEach((above) => above.rise());
    _tell();
  }

  var _tells = false;

  void _tell() {
    if (_tells) return;
    _tells = true;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) {
        _tells = false;
        notifyListeners();
      })
      ..ensureVisualUpdate();
  }

  void remove(StackedPanel panel) {
    if (!_open.remove(panel)) return;
    _presses.end((other) => _isWithin(other, panel));
    _tell();
    _hearBack();
    if (_open.isNotEmpty) return;
    FocusManager.instance.removeEarlyKeyEventHandler(_onKeyElsewhere);
  }

  /// Escape closes the topmost panel. A panel hands every key that nothing inside it has taken to this.
  KeyEventResult onKey(KeyEvent event) {
    const escape = SingleActivator(LogicalKeyboardKey.escape);
    if (!escape.accepts(event, HardwareKeyboard.instance)) {
      return KeyEventResult.ignored;
    }
    final top = this.top;
    if (top == null) return KeyEventResult.ignored;
    // Escape belongs to the input method until it has finished the word. Pass the key to the system,
    // not to a shortcut further up the page.
    final composing = primaryFocus?.context
        ?.findAncestorStateOfType<EditableTextState>()
        ?.textEditingValue
        .composing;
    if (composing != null && composing.isValid && !composing.isCollapsed) {
      return KeyEventResult.skipRemainingHandlers;
    }
    // A key that is held down closes one.
    if (event is KeyDownEvent) top.askToClose();
    return KeyEventResult.handled;
  }

  /// While the focus is elsewhere, no panel hears the key. The page must not take it before.
  KeyEventResult _onKeyElsewhere(KeyEvent event) =>
      top?.hasFocus ?? true ? KeyEventResult.ignored : onKey(event);

  /// Whether Back has done something in this frame. Each route around that hears of the same Back.
  var _wentBack = false;

  /// Back closes the topmost panel, or does what comes before that. Says whether there was something.
  bool goBack() {
    if (_wentBack) return true;
    if (!wantsBack) return false;
    _wentBack = true;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) => _wentBack = false)
      ..ensureVisualUpdate();
    _beforePanels.isEmpty ? top!.askToClose() : _beforePanels.last();
    return true;
  }

  /// Comes here when no route has taken it, so for an application without a Navigator.
  @override
  Future<bool> didPopRoute() async => goBack();

  final _presses = PanelPresses<StackedPanel>();

  /// A finger or a mouse goes down while [panel] is open: in it, on its trigger, or outside of it. The
  /// panels hear of it from the top to the bottom, and the first one to say what it means is right. Outside
  /// of the one that it is for it closes that, if it still is for that one once it is a press.
  void goDown(
    PointerDownEvent down,
    StackedPanel panel, {
    required bool isOutside,
  }) {
    if (_presses.isTaken(down.pointer)) return;
    if (!isOutside) {
      _presses.within(panel, down);
    } else if (panel == topForPress) {
      _presses.outside(
        panel,
        down,
        onPress: (panel) {
          if (panel == topForPress) panel.askToClose();
        },
      );
    }
  }

  /// A screen reader presses [control], which stands in the panel [around] or on the page, and which no
  /// pointer went down on. Outside of the panel that a press is for that closes this one, as with a finger.
  /// Says whether it did so, because it then means nothing to the control.
  bool closeForPress(FocusNode control, {required StackedPanel? around}) {
    final top = topForPress;
    if (top == null || top.isTrigger(control)) return false;
    // What stands above it, such as a toast, is not outside of it.
    if (panels.indexOf(top) <= (around == null ? -1 : panels.indexOf(around))) {
      return false;
    }
    top.askToClose();
    return true;
  }

  /// Whether this pointer only closes a panel, and means nothing to what lies under it.
  bool hasTaken(int pointer) => _presses.isOutside(pointer);

  static bool _isWithin(StackedPanel? panel, StackedPanel outer) =>
      panel != null && (panel == outer || _isWithin(panel.outer, outer));
}
