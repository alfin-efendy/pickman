/// The focus of a panel: how it comes in, where Tab leads it, and how it goes back.
library;

import 'package:flutter/widgets.dart';

import 'panel_stack.dart';
import 'trigger_scope.dart';

/// Knows the places that the focus can have in a panel and at its trigger. A `Panel` makes one for itself.
class PanelFocus {
  PanelFocus({
    required String name,
    required this.controls,
    required this.close,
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

  /// Around the trigger, to go on from there when no control in it can have the focus. Tab passes it by.
  final place = FocusNode(skipTraversal: true);

  /// The controls in the trigger.
  final TriggerControls controls;

  /// Asks the application to close the panel.
  final VoidCallback close;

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

  /// Tab goes on in the panel. Says whether there was somewhere to go.
  bool goOn({required bool forward}) {
    final now = FocusManager.instance.primaryFocus;
    return now == null || (forward ? now.nextFocus() : now.previousFocus());
  }

  /// Goes out of the panel and closes it: on after the trigger, or back to the trigger itself. From one that
  /// cannot have the focus it goes on as if it stood there.
  void leave({required bool forward}) {
    final home = _home;
    final canStay = home != null && home.canRequestFocus;
    final from = canStay ? home : place;
    from.requestFocus();
    if (forward) {
      from.nextFocus();
    } else if (!canStay) {
      from.previousFocus();
    }
    close();
  }

  void dispose() {
    scope.dispose();
    self.dispose();
    place.dispose();
  }
}
