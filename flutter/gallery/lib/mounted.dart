import 'package:flutter/widgets.dart';

import 'live_page.dart';
import 'mounts.g.dart';

/// Holds the options of a component as an application does: a value that the component changes goes
/// back into them. The pages of the gallery and the cases mount every component through it.
class Mounted extends StatefulWidget {
  const Mounted({
    super.key,
    required this.mount,
    this.options = const {},
    this.changes = const {},
    this.onEvent,
  });

  /// The component alone, or in a fixture.
  final Mount mount;

  /// What the options are at the start, as JSON holds them. On a [LivePage], `open` is then no.
  final Map<String, Object?> options;

  /// The option that each event changes, as in `componentChanges`.
  final Map<String, String> changes;

  /// Is told every event of the component.
  final Emit? onEvent;

  @override
  State<Mounted> createState() => MountedState();
}

class MountedState extends State<Mounted> {
  /// The options now.
  late Map<String, Object?> options = {
    ...widget.options,
    if (widget.options['open'] == true) 'open': LivePage.opensPanels(context),
  };

  /// Changes options from outside the component, which fires nothing.
  void set(Map<String, Object?> changes) =>
      setState(() => options = {...options, ...changes});

  void _take(String event, [Object? value]) {
    final given = _json(value);
    widget.onEvent?.call(event, given);
    if (widget.changes[event] case final option? when mounted) {
      set({option: given});
    }
  }

  @override
  Widget build(BuildContext context) => widget.mount(options, _take);
}

/// The value of an event as JSON would hold it.
Object? _json(Object? value) => switch (value) {
  Enum(:final name) => name,
  Iterable() => [for (final one in value) _json(one)],
  _ => value,
};
