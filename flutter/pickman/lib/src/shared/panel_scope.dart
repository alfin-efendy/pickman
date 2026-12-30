/// What everything that stands in a panel knows of it.
library;

import 'package:flutter/widgets.dart';

import 'panel_stack.dart';

/// Stands around all that a panel draws. A panel in there belongs to this one and leaves with it, and a
/// control in there is pressed in it and not outside of it.
class PanelScope extends InheritedWidget {
  const PanelScope({
    super.key,
    required this.panel,
    required this.isIn,
    required super.child,
  });

  final StackedPanel panel;

  /// Whether the panel is there, and not on its way out.
  final bool isIn;

  /// The one around [context], or null on the page.
  static PanelScope? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PanelScope>();

  /// The panel around [context], for a handler, which does not wait for a change of it.
  static StackedPanel? panelAround(BuildContext context) =>
      context.getInheritedWidgetOfExactType<PanelScope>()?.panel;

  @override
  bool updateShouldNotify(PanelScope before) =>
      panel != before.panel || isIn != before.isIn;
}
