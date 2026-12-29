/// The focus in a group of entries, of which Tab reaches one and the arrow keys the others.
library;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';

/// The focus node of each entry, and the index of the one that has the focus.
typedef GroupEntries = ({List<FocusNode> nodes, int? focused});

/// Moves the focus in a group, as section 2 of the components says: Tab goes to one entry, the arrow
/// keys, Home and End go to the others, with loop, and past what is disabled.
///
/// [builder] gives each entry its focus node. The group itself never keeps the focus: when [focusNode]
/// gets it, from the application or from a Label, it goes on to the entry that Tab would reach.
class GroupFocus extends StatefulWidget {
  const GroupFocus({
    super.key,
    required this.length,
    required this.direction,
    required this.chosen,
    this.remembers = false,
    required this.isDisabled,
    this.focusNode,
    required this.onMove,
    required this.builder,
  });

  /// How many entries there are.
  final int length;

  final GroupDirection direction;

  /// The index of the chosen entry, or of the first of several.
  final int? chosen;

  /// Whether Tab comes back to the entry that had the focus last, and not to the chosen one.
  final bool remembers;

  final bool Function(int index) isDisabled;

  final FocusNode? focusNode;

  /// A key has led to this entry, which has the focus now.
  final ValueChanged<int> onMove;

  final Widget Function(BuildContext context, GroupEntries entries) builder;

  @override
  State<GroupFocus> createState() => _GroupFocusState();
}

class _GroupFocusState extends State<GroupFocus> {
  static const _keys = [
    SingleActivator(LogicalKeyboardKey.arrowLeft),
    SingleActivator(LogicalKeyboardKey.arrowRight),
    SingleActivator(LogicalKeyboardKey.arrowUp),
    SingleActivator(LogicalKeyboardKey.arrowDown),
    SingleActivator(LogicalKeyboardKey.home),
    SingleActivator(LogicalKeyboardKey.end),
  ];

  FocusNode? _own;
  late FocusNode _group;

  final _nodes = <FocusNode>[];
  int? _focused;

  /// The entry that had the focus last.
  int? _last;

  @override
  void initState() {
    super.initState();
    _takeGroup();
    _fit();
  }

  @override
  void didUpdateWidget(GroupFocus before) {
    super.didUpdateWidget(before);
    if (before.focusNode != widget.focusNode) {
      _group.removeListener(_passOn);
      _takeGroup();
    }
    _fit();
  }

  @override
  void dispose() {
    _group.removeListener(_passOn);
    _own?.dispose();
    for (final node in _nodes) {
      node.dispose();
    }
    super.dispose();
  }

  void _takeGroup() =>
      _group = (widget.focusNode ?? (_own ??= FocusNode()))
        ..addListener(_passOn);

  void _fit() {
    while (_nodes.length > widget.length) {
      _nodes.removeLast().dispose();
    }
    while (_nodes.length < widget.length) {
      _nodes.add(FocusNode()..addListener(_focusChanged));
    }
    if ((_focused ?? 0) >= widget.length) _focused = null;
    if ((_last ?? 0) >= widget.length) _last = null;
  }

  void _focusChanged() {
    if (!mounted) return;
    final at = _nodes.indexWhere((node) => node.hasFocus);
    final focused = at < 0 ? null : at;
    if (focused == _focused) return;
    setState(() {
      _focused = focused;
      _last = focused ?? _last;
    });
  }

  void _passOn() {
    if (!_group.hasPrimaryFocus) return;
    if (_target case final target?) _nodes[target].requestFocus();
  }

  /// The entry that Tab goes to, or null when all are disabled.
  int? get _target {
    for (final index in [
      // Tab leaves the group from wherever the focus is.
      _focused,
      if (widget.remembers) _last,
      widget.chosen,
    ]) {
      if (index != null && !widget.isDisabled(index)) return index;
    }
    return nextInGroup(
      widget.length,
      null,
      LogicalKeyboardKey.home,
      widget.isDisabled,
    );
  }

  KeyEventResult _onKey(FocusNode node, KeyEvent event) {
    final from = _focused;
    final isOne = _keys.any(
      (key) => key.accepts(event, HardwareKeyboard.instance),
    );
    if (from == null || !isOne) return KeyEventResult.ignored;
    final next = nextInGroup(
      widget.length,
      from,
      event.logicalKey,
      widget.isDisabled,
      GroupOptions(direction: widget.direction),
    );
    if (next == null) return KeyEventResult.ignored;
    _nodes[next].requestFocus();
    widget.onMove(next);
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    final target = _target;
    for (final (index, node) in _nodes.indexed) {
      node.skipTraversal = index != target;
    }
    return Focus(
      focusNode: _group,
      canRequestFocus: target != null,
      skipTraversal: true,
      // A screen reader gets the group and its entries, and not this in between.
      includeSemantics: false,
      onKeyEvent: _onKey,
      child: widget.builder(context, (nodes: _nodes, focused: _focused)),
    );
  }
}
