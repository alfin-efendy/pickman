/// The focus of a panel: how it comes in, where Tab leads it, and how it goes back.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'panel_stack.dart';
import 'trigger_scope.dart';

/// Moves the focus for all the panels that came or went in one frame, as soon as that is drawn: first those that
/// went give it back, and then the one that has opened takes it. So it ends in that one, whichever of them
/// was built first.
final panelFocusTurn = PanelFocusTurn._();

class PanelFocusTurn {
  PanelFocusTurn._();

  final _went = <({VoidCallback giveBack, VoidCallback shut})>[];
  final _opened = <VoidCallback>[];
  var _isComing = false;

  /// A panel begins to leave. It calls [shut] once the focus has moved.
  void leave({required VoidCallback giveBack, required VoidCallback shut}) {
    _went.add((giveBack: giveBack, shut: shut));
    _come();
  }

  /// A panel has opened and wants the focus.
  void open(VoidCallback take) {
    _opened.add(take);
    _come();
  }

  void _come() {
    if (_isComing) return;
    _isComing = true;
    SchedulerBinding.instance
      ..addPostFrameCallback((_) {
        _isComing = false;
        final went = [..._went];
        final opened = [..._opened];
        _went.clear();
        _opened.clear();
        for (final (:giveBack, shut: _) in went) {
          giveBack();
        }
        for (final take in opened) {
          take();
        }
        // The focus moves at the end of this turn.
        Future.microtask(() {
          for (final (giveBack: _, :shut) in went) {
            shut();
          }
        });
      })
      ..ensureVisualUpdate();
  }
}

/// Knows the places that the focus can have in a panel and at its trigger. A `Panel` makes one for itself.
class PanelFocus {
  PanelFocus({
    required String name,
    required this.controls,
    required this.close,
    required this.leaveAround,
  }) : scope = FocusScopeNode(
         debugLabel: name,
         skipTraversal: true,
         traversalEdgeBehavior: TraversalEdgeBehavior.stop,
         onKeyEvent: (_, event) => panelStack.onKey(event),
       );

  /// Around all that stands in the panel. Tab stops at its ends, and does not come in from the page.
  final FocusScopeNode scope;

  /// The panel itself, for one without a control.
  final self = FocusNode(skipTraversal: true);

  /// For what scrolls in the panel, which the keys move unless a control inside takes them.
  final scroll = ScrollController();

  /// Around the trigger, to go on from there when no control in it can have the focus. Tab passes it by.
  final place = FocusNode(skipTraversal: true);

  /// The controls in the trigger.
  final TriggerControls controls;

  /// Asks the application to close the panel.
  final VoidCallback close;

  /// Does in the panel around this one what Tab does past the last control there.
  final VoidCallback leaveAround;

  /// The one that opened the panel.
  FocusNode? opener;

  /// The control that the focus goes back to.
  FocusNode? get _home => switch (opener) {
    final opener? when controls.contains(opener) => opener,
    _ => controls.first,
  };

  /// The control in the panel that Tab reaches first.
  FocusNode? get firstControl {
    final first = _policy?.findFirstFocus(scope, ignoreCurrentFocus: true);
    return first == scope ? null : first;
  }

  FocusTraversalPolicy? get _policy => switch (scope.context) {
    final inside? =>
      FocusTraversalGroup.maybeOf(inside) ?? ReadingOrderTraversalPolicy(),
    null => null,
  };

  /// Goes to the control that [choose] gives, or to the panel itself when that gives none. Without [choose]
  /// it stays where it is.
  void enter(FocusNode? Function(PanelFocus focus)? choose) {
    if (scope.context == null) return;
    scope.canRequestFocus = true;
    if (choose == null) return;
    _isPressed = false;
    final node = choose(this) ?? self;
    // As with Tab, what has to be scrolled to comes into view. That ends at the panel, which stands in none
    // of the lists of the page.
    _policy!.requestFocusCallback(
      node,
      alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
    );
    // One that turns round on its way out may stand scrolled past it.
    Scrollable.ensureVisible(
      node.context!,
      alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtStart,
    );
  }

  /// Goes back to the trigger, if it still is in the panel.
  void goBack() {
    if (scope.hasFocus) _home?.requestFocus();
  }

  /// Takes no focus any more, because the panel leaves. What is left of it in there goes to no control: only
  /// the application knows a good one.
  void shut() {
    if (scope.hasFocus) scope.unfocus();
    scope.canRequestFocus = false;
  }

  static final _ways = {
    LogicalKeyboardKey.arrowUp: const ScrollIntent(direction: AxisDirection.up),
    LogicalKeyboardKey.arrowDown: const ScrollIntent(
      direction: AxisDirection.down,
    ),
    LogicalKeyboardKey.arrowLeft: const ScrollIntent(
      direction: AxisDirection.left,
    ),
    LogicalKeyboardKey.arrowRight: const ScrollIntent(
      direction: AxisDirection.right,
    ),
    LogicalKeyboardKey.pageUp: const ScrollIntent(
      direction: AxisDirection.up,
      type: ScrollIncrementType.page,
    ),
    LogicalKeyboardKey.pageDown: const ScrollIntent(
      direction: AxisDirection.down,
      type: ScrollIncrementType.page,
    ),
  };

  /// A key that no control inside has taken scrolls the panel, by as much as Flutter does it elsewhere,
  /// and at once under [reduced] motion.
  KeyEventResult scrollBy(KeyEvent event, {required bool reduced}) {
    if (!scroll.hasClients) return KeyEventResult.ignored;
    // The shortcuts for moving the caret stand above the panel, in WidgetsApp. A text field has not had
    // its turn yet, even though its focus node has already passed the key on.
    if (primaryFocus?.context?.findAncestorStateOfType<EditableTextState>() !=
        null) {
      return KeyEventResult.ignored;
    }
    final position = scroll.position;
    final ScrollPosition(:minScrollExtent, :maxScrollExtent) = position;
    if (maxScrollExtent <= minScrollExtent) return KeyEventResult.ignored;
    bool isKey(LogicalKeyboardKey key) =>
        SingleActivator(key).accepts(event, HardwareKeyboard.instance);

    final way = _ways.entries.where((way) => isKey(way.key)).firstOrNull?.value;
    if (isKey(LogicalKeyboardKey.home)) {
      position.jumpTo(minScrollExtent);
    } else if (isKey(LogicalKeyboardKey.end)) {
      position.jumpTo(maxScrollExtent);
    } else if (way != null) {
      final inside = position.context.notificationContext!;
      if (reduced) {
        final by = ScrollAction.getDirectionalIncrement(
          Scrollable.of(inside),
          way,
        );
        final to = position.pixels + by;
        position.jumpTo(clampDouble(to, minScrollExtent, maxScrollExtent));
      } else {
        ScrollAction().invoke(way, inside);
      }
    } else {
      return KeyEventResult.ignored;
    }
    return KeyEventResult.handled;
  }

  /// Whether the panel itself has the focus because of a press, and so between any two of its controls.
  var _isPressed = false;

  /// The mouse has pressed the panel where no control is, and [before] had the focus until then. The panel itself has
  /// it now, so that the keys scroll it, unless a control in it has it, or another one elsewhere since.
  void takePress(FocusNode? before) {
    final now = FocusManager.instance.primaryFocus;
    final isFree = scope.hasFocus
        ? scope.hasPrimaryFocus
        : now == null || now is FocusScopeNode || now == before;
    if (!isFree) return;
    self.requestFocus();
    _isPressed = true;
  }

  /// Tab goes on in the panel. Says whether there was somewhere to go.
  bool goOn({required bool forward}) {
    final now = FocusManager.instance.primaryFocus;
    final wasPressed = _isPressed && now == self;
    _isPressed = false;
    // Then it goes to the first control or to the last one. From the panel itself, Shift+Tab would lead out of it.
    if (wasPressed) self.unfocus();
    final from = wasPressed ? scope : now;
    return from == null || (forward ? from.nextFocus() : from.previousFocus());
  }

  /// Goes out of the panel and closes it: on after the trigger, or back to the trigger itself. From one that
  /// cannot have the focus it goes on as if it stood there. When nothing follows the trigger in the panel that it
  /// stands in, it goes out of that too.
  void leave({required bool forward}) {
    final home = _home;
    final canStay = home != null && home.canRequestFocus;
    final from = canStay ? home : place;
    from.requestFocus();
    final isAtEnd = forward && !from.nextFocus();
    if (!forward && !canStay) from.previousFocus();
    close();
    if (isAtEnd) leaveAround();
  }

  void dispose() {
    scope.dispose();
    self.dispose();
    scroll.dispose();
    place.dispose();
  }
}
