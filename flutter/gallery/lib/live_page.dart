import 'package:flutter/widgets.dart';

/// Stands around the examples of a page of the gallery. They share one window there, so panels that are open
/// from the start would cover each other and take each other's presses: they start closed. An example alone,
/// for a picture, a sweep or a case, stands in none of these and is as its file says.
class LivePage extends InheritedWidget {
  const LivePage({super.key, required super.child});

  /// Whether a panel that is open from the start is open here. An example that is written by hand asks this.
  static bool opensPanels(BuildContext context) =>
      context.getInheritedWidgetOfExactType<LivePage>() == null;

  @override
  bool updateShouldNotify(LivePage before) => false;
}
