/// The focus in a group of entries, of which Tab reaches one and the arrow keys the others.
library;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';

/// The focus node of each entry by its id, and the entry to keep in view.
typedef GroupState = ({Map<Object, FocusNode> nodes, InView? inView});

/// The id of the entry to keep in view: the one that was chosen or got the focus last. [turn] is another
/// one each time that this happens, also when it is the same entry again.
typedef InView = ({Object id, int turn});

/// Moves the focus in a group, as section 2 of the components says: Tab goes to one entry, the arrow
/// keys, Home and End go to the others, with loop, and past what is disabled.
///
/// [builder] gives each entry its focus node. A node and what is remembered of it belong to the id of the
/// entry, so they go with it when the application changes the entries. An entry that goes while it has the
/// focus gives it to the one that Tab reaches.
///
/// When the application chooses another entry, the focus stays on the one that has it, and the next key
/// leads on from there. The entry that was chosen comes into view, and then the one that the key leads to.
///
/// The group itself never keeps the focus: when [focusNode] gets it, from the application or from a Label,
/// it goes on to the entry that Tab would reach.
class GroupFocus extends StatefulWidget {
  const GroupFocus({
    super.key,
    required this.entries,
    required this.direction,
    required this.chosen,
    this.remembers = false,
    this.focusNode,
    required this.onMove,
    required this.builder,
  });

  final List<GroupEntry> entries;

  final GroupDirection direction;

  /// The ids of the chosen entries, in their order.
  final List<Object> chosen;

  /// Whether several can be chosen. Tab then comes back to the entry that had the focus last, and not to a
  /// chosen one.
  final bool remembers;

  final FocusNode? focusNode;

  /// A key has led to the entry at this index, which has the focus now.
  final ValueChanged<int> onMove;

  final Widget Function(BuildContext context, GroupState state) builder;

  /// The one that is chosen where only one can be.
  Object? get _single => remembers ? null : chosen.firstOrNull;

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

  final _nodes = <Object, FocusNode>{};

  /// The entry that has the focus.
  Object? _focused;

  /// The entry that had the focus last.
  Object? _last;

  InView? _inView;
  var _turn = 0;

  @override
  void initState() {
    super.initState();
    _takeGroup();
    _fit();
    _show(widget._single);
  }

  @override
  void didUpdateWidget(GroupFocus before) {
    super.didUpdateWidget(before);
    if (before.focusNode != widget.focusNode) {
      _group.removeListener(_passOn);
      _takeGroup();
    }
    _fit();
    final chosen = widget._single;
    if (chosen != before._single) _show(chosen ?? _focused);
  }

  @override
  void dispose() {
    _group.removeListener(_passOn);
    _own?.dispose();
    for (final node in _nodes.values) {
      node.dispose();
    }
    super.dispose();
  }

  void _takeGroup() =>
      _group = (widget.focusNode ?? (_own ??= FocusNode()))
        ..addListener(_passOn);

  /// Gives each new entry a node, and takes back that of each one that is gone.
  void _fit() {
    final ids = {for (final entry in widget.entries) entry.id};
    for (final id in ids) {
      _nodes[id] ??= FocusNode()..addListener(_focusChanged);
    }
    final gone = [
      for (final id in _nodes.keys)
        if (!ids.contains(id)) id,
    ];
    if (gone.contains(_last)) _last = null;
    if (gone.contains(_inView?.id)) _show(widget._single);
    if (_focused case final id? when !_canHaveFocus(id)) {
      final hadFocus = _nodes[id]!.hasFocus;
      _focused = null;
      // A new entry can take the focus only once it stands in the tree. A disabled
      // entry, like one that went away, must not send it back out of the group.
      if (hadFocus) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted) return;
          final now = FocusManager.instance.primaryFocus;
          if (now == null || now is FocusScopeNode || _group.hasFocus) {
            _nodes[_target]?.requestFocus();
          }
        });
      }
    }
    for (final id in gone) {
      final node = _nodes.remove(id)!..removeListener(_focusChanged);
      // Its entry still stands in the tree until the end of this frame.
      WidgetsBinding.instance.addPostFrameCallback((_) => node.dispose());
    }
  }

  void _show(Object? id) =>
      _inView = id == null ? null : (id: id, turn: ++_turn);

  void _focusChanged() {
    if (!mounted) return;
    final focused = _nodes.entries
        .where((entry) => entry.value.hasFocus)
        .firstOrNull
        ?.key;
    if (focused == _focused) return;
    setState(() {
      _focused = focused;
      _last = focused ?? _last;
      if (focused != null) _show(focused);
    });
  }

  void _passOn() {
    if (_group.hasPrimaryFocus) _nodes[_target]?.requestFocus();
  }

  bool _canHaveFocus(Object id) =>
      widget.entries.any((entry) => entry.id == id && !entry.disabled);

  /// The entry that Tab goes to, or null when all are disabled.
  Object? get _target => [
    // Tab leaves the group from wherever the focus is.
    ?_focused,
    if (widget.remembers) ?_last,
    ...widget.chosen,
    for (final entry in widget.entries) entry.id,
  ].where(_canHaveFocus).firstOrNull;

  KeyEventResult _onKey(FocusNode node, KeyEvent event) {
    final from = widget.entries.indexWhere((entry) => entry.id == _focused);
    final isOne = _keys.any(
      (key) => key.accepts(event, HardwareKeyboard.instance),
    );
    if (from < 0 || !isOne) return KeyEventResult.ignored;
    final next = nextInGroup(
      widget.entries,
      from,
      event.logicalKey,
      GroupOptions(direction: widget.direction),
    );
    if (next == null) return KeyEventResult.ignored;
    final id = widget.entries[next].id;
    // Home or End can lead back to an entry the user has scrolled away.
    if (id == _focused) setState(() => _show(id));
    _nodes[id]!.requestFocus();
    widget.onMove(next);
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    final target = _target;
    for (final MapEntry(key: id, value: node) in _nodes.entries) {
      node.skipTraversal = id != target;
    }
    return Focus(
      focusNode: _group,
      canRequestFocus: target != null,
      skipTraversal: true,
      // A screen reader gets the group and its entries, and not this in between.
      includeSemantics: false,
      onKeyEvent: _onKey,
      child: widget.builder(context, (nodes: _nodes, inView: _inView)),
    );
  }
}
