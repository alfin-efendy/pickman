/// What a control learns of the panel that it opens.
library;

import 'package:flutter/widgets.dart';

/// What a panel sets for its trigger. A control reads it with [TriggerScope.of]: it is announced with
/// [expanded], tells of its press with [onPress], and hands its focus node to [controls], so that the panel
/// can give the focus back. Every control that stands on `Pressable` does so by itself.
///
/// It stands around the trigger and not around the panel, whose controls belong to nobody's trigger.
class TriggerScope extends InheritedWidget {
  const TriggerScope({
    super.key,
    required bool this.expanded,
    required ValueChanged<FocusNode> this.onPress,
    required TriggerControls this.controls,
    required super.child,
  });

  /// Where nothing is a trigger, also when a scope stands further out.
  const TriggerScope.none({super.key, required super.child})
    : expanded = null,
      onPress = null,
      controls = null;

  /// Whether the panel is open, or null where there is no panel.
  final bool? expanded;

  /// Is told each press, after the control has done what the application wants of it. It gets the focus
  /// node of the control.
  final ValueChanged<FocusNode>? onPress;

  final TriggerControls? controls;

  /// The scope around [context], or an empty one for a control that is no trigger.
  static TriggerScope of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<TriggerScope>() ?? _none;

  static const _none = TriggerScope.none(child: SizedBox.shrink());

  @override
  bool updateShouldNotify(TriggerScope before) =>
      expanded != before.expanded ||
      onPress != before.onPress ||
      controls != before.controls;
}

/// The controls in a trigger, by their focus nodes. It tells whenever one comes or goes.
class TriggerControls extends ChangeNotifier {
  final _nodes = <FocusNode>[];

  bool get isEmpty => _nodes.isEmpty;

  FocusNode? get first => _nodes.firstOrNull;

  FocusNode? get last => _nodes.lastOrNull;

  bool contains(FocusNode node) => _nodes.contains(node);

  void add(FocusNode node) {
    _nodes.add(node);
    notifyListeners();
  }

  void remove(FocusNode node) {
    if (_nodes.remove(node)) notifyListeners();
  }
}
