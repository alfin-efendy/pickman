import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/cut_text.dart';
import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/scroll_row.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/report.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// A row of options that share one pill. Single selection:
/// ```dart
/// PmToggleGroup(
///   label: 'Theme',
///   items: [
///     PmToggleGroupItem(value: 'light', label: 'Light'),
///     PmToggleGroupItem(value: 'dark', label: 'Dark'),
///   ],
///   value: theme,
///   onValueChange: (value) => setState(() => theme = value),
/// )
/// ```
class PmToggleGroup extends StatefulWidget {
  /// Single selection: at most one item is chosen.
  const PmToggleGroup({
    super.key,
    this.label,
    required this.items,
    this.value,
    this.onValueChange,
    this.stretch = ToggleGroupDefaults.stretch,
    this.disabled = ToggleGroupDefaults.disabled,
    this.focusNode,
  }) : multiple = false,
       values = const [],
       onValuesChange = null;

  /// Multiple selection: any number of items can be chosen.
  const PmToggleGroup.multiple({
    super.key,
    this.label,
    required this.items,
    List<String> value = const [],
    ValueChanged<List<String>>? onValueChange,
    this.stretch = ToggleGroupDefaults.stretch,
    this.disabled = ToggleGroupDefaults.disabled,
    this.focusNode,
  }) : multiple = true,
       values = value,
       value = null,
       onValueChange = null,
       onValuesChange = onValueChange;

  /// The group's name, announced only. Required outside a Field.
  final String? label;

  final List<PmToggleGroupItem> items;
  final bool multiple;

  /// Single: the value of the chosen item, or null.
  final String? value;

  /// Multiple: the values of the chosen items, in the order of [items].
  final List<String> values;

  /// Single selection callback.
  final ValueChanged<String>? onValueChange;

  /// Multiple selection callback.
  final ValueChanged<List<String>>? onValuesChange;

  /// Takes the whole width, all items equally wide.
  final bool stretch;

  final bool disabled;

  /// The focus of the group. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  State<PmToggleGroup> createState() => _PmToggleGroupState();
}

class _PmToggleGroupState extends State<PmToggleGroup>
    with TickerProviderStateMixin {
  /// The pill x position (single selection only).
  late final _pillX = MovingValue(this, 0, MovingKind.place);

  /// The pill width (single selection only).
  late final _pillWidth = MovingValue(this, 0, MovingKind.place);

  /// The pill opacity.
  late final _pillOpacity = MovingValue(this, 0, MovingKind.look);

  /// Whether the pill has had a target before.
  var _hadPill = false;

  /// Focus nodes for each item.
  List<FocusNode> _itemFocuses = [];

  /// Keys to track the layout of each item, for pill positioning.
  List<GlobalKey> _itemKeys = [];

  /// The index of the item that last had the focus.
  int? _lastFocused;

  final _listKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    _syncFocuses();
  }

  @override
  void didUpdateWidget(PmToggleGroup before) {
    super.didUpdateWidget(before);
    if (before.items.length != widget.items.length) _syncFocuses();
  }

  void _syncFocuses() {
    for (var i = widget.items.length; i < _itemFocuses.length; i++) {
      _itemFocuses[i]
        ..removeListener(_onFocusChanged)
        ..dispose();
    }
    _itemFocuses = [
      for (var i = 0; i < widget.items.length; i++)
        i < _itemFocuses.length
            ? _itemFocuses[i]
            : (FocusNode()..addListener(_onFocusChanged)),
    ];
    _itemKeys = [
      for (var i = 0; i < widget.items.length; i++)
        i < _itemKeys.length ? _itemKeys[i] : GlobalKey(),
    ];
  }

  void _onFocusChanged() {
    for (var i = 0; i < _itemFocuses.length; i++) {
      if (_itemFocuses[i].hasFocus) {
        setState(() => _lastFocused = i);
        return;
      }
    }
  }

  @override
  void dispose() {
    _pillX.dispose();
    _pillWidth.dispose();
    _pillOpacity.dispose();
    for (final focus in _itemFocuses) {
      focus
        ..removeListener(_onFocusChanged)
        ..dispose();
    }
    super.dispose();
  }

  bool _isSelected(int index) {
    final item = widget.items[index];
    if (widget.multiple) return widget.values.contains(item.value);
    return widget.value == item.value;
  }

  bool _isItemDisabled(int index) =>
      widget.disabled || widget.items[index].disabled;

  void _choose(int index) {
    final item = widget.items[index];
    if (widget.multiple) {
      final current = List<String>.of(widget.values);
      if (current.contains(item.value)) {
        current.remove(item.value);
      } else {
        current.add(item.value);
      }
      // Reorder to match items order.
      final ordered = <String>[
        for (final entry in widget.items)
          if (current.contains(entry.value)) entry.value,
      ];
      widget.onValuesChange?.call(ordered);
    } else {
      if (widget.value == item.value) return;
      widget.onValueChange?.call(item.value);
    }
  }

  void _onItemKey(int index, LogicalKeyboardKey key) {
    final next = nextInGroup(
      widget.items.length,
      index,
      key,
      _isItemDisabled,
      const GroupOptions(direction: GroupDirection.row, loop: true),
    );
    if (next == null) return;
    _itemFocuses[next].requestFocus();
    _lastFocused = next;
    // In single selection, arrow keys also choose.
    if (!widget.multiple) _choose(next);
  }

  int? get _selectedIndex {
    if (widget.multiple || widget.value == null) return null;
    for (var i = 0; i < widget.items.length; i++) {
      if (widget.items[i].value == widget.value) return i;
    }
    return null;
  }

  /// The index of the item that Tab should land on.
  int? _tabTarget(bool allDisabled) {
    if (allDisabled) return null;
    if (widget.items.every((item) => item.disabled)) return null;
    // Last focused, then first selected, then first enabled.
    if (_lastFocused != null &&
        _lastFocused! < widget.items.length &&
        !_isItemDisabled(_lastFocused!)) {
      return _lastFocused;
    }
    for (var i = 0; i < widget.items.length; i++) {
      if (_isSelected(i) && !_isItemDisabled(i)) return i;
    }
    return nextInGroup(
      widget.items.length,
      null,
      LogicalKeyboardKey.home,
      _isItemDisabled,
    );
  }

  String _slug(String value) => value
      .toLowerCase()
      .replaceAll(RegExp(r'[^\p{L}\p{N}]+', unicode: true), '-')
      .replaceAll(RegExp(r'^-|-$'), '');

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = ToggleGroupLook(theme.colors, theme.text, theme.iconScale);
    final groupLabel = widget.label ?? field.label;
    final allDisabled = widget.disabled || field.disabled;

    if (widget.value != null &&
        !widget.items.any((item) => item.value == widget.value)) {
      report(
        'PmToggleGroup "$groupLabel"',
        'the value "${widget.value}" is not in the items.',
      );
    }

    _pillX.reduced = theme.reduced;
    _pillWidth.reduced = theme.reduced;
    _pillOpacity.reduced = theme.reduced;

    final height = look.itemHeight();
    final tabTarget = _tabTarget(allDisabled);

    final content = Surface(
      radius: look.listRadius(),
      fill: look.listFill(),
      child: Padding(
        padding: EdgeInsets.symmetric(
          horizontal: look.listPaddingX(),
          vertical: look.listPaddingY(),
        ),
        child: Part(
          'list',
          child: _PillLayout(
            key: _listKey,
            height: height,
            look: look,
            selectedIndex: _selectedIndex,
            pillX: _pillX,
            pillWidth: _pillWidth,
            pillOpacity: _pillOpacity,
            hadPill: _hadPill,
            onHadPill: () => _hadPill = true,
            isMultiple: widget.multiple,
            itemKeys: _itemKeys,
            child: Row(
              mainAxisSize: widget.stretch
                  ? MainAxisSize.max
                  : MainAxisSize.min,
              children: [
                for (var i = 0; i < widget.items.length; i++)
                  _buildItem(context, i, look, height, allDisabled, tabTarget),
              ],
            ),
          ),
        ),
      ),
    );

    return Semantics.fromProperties(
      container: true,
      explicitChildNodes: true,
      properties: SemanticsProperties(
        role: widget.multiple ? null : SemanticsRole.radioGroup,
        label: groupLabel,
        enabled: !allDisabled,
      ),
      // Stretch fills the width, so it cannot scroll. Without it, the row scrolls when too narrow.
      child: widget.stretch ? content : ScrollRow(child: content),
    );
  }

  Widget _buildItem(
    BuildContext context,
    int index,
    ToggleGroupLook look,
    double height,
    bool allDisabled,
    int? tabTarget,
  ) {
    final item = widget.items[index];
    final isDisabled = allDisabled || item.disabled;
    final isSelected = _isSelected(index);
    final minWidth = look.itemMinWidth(labelHidden: item.labelHidden);

    final partName = 'item/${_slug(item.value)}';

    // Set skip traversal based on tab target.
    _itemFocuses[index].skipTraversal = isDisabled || index != tabTarget;

    Widget result = Part(
      partName,
      // A parent Focus for arrow keys. It is not in the tab order: the child Pressable is.
      child: Focus(
        skipTraversal: true,
        canRequestFocus: false,
        onKeyEvent: (node, event) {
          if (event is! KeyDownEvent) return KeyEventResult.ignored;
          final key = event.logicalKey;
          if (key == LogicalKeyboardKey.arrowLeft ||
              key == LogicalKeyboardKey.arrowRight ||
              key == LogicalKeyboardKey.home ||
              key == LogicalKeyboardKey.end) {
            _onItemKey(index, key);
            return KeyEventResult.handled;
          }
          return KeyEventResult.ignored;
        },
        child: Pressable(
          least: look.pressArea(),
          disabled: isDisabled,
          focusNode: _itemFocuses[index],
          keys: const [
            LogicalKeyboardKey.space,
            LogicalKeyboardKey.enter,
            LogicalKeyboardKey.numpadEnter,
          ],
          onPress: isDisabled ? null : () => _choose(index),
          semantics: SemanticsProperties(
            button: widget.multiple ? true : null,
            checked: !widget.multiple ? isSelected : null,
            toggled: widget.multiple ? isSelected : null,
            inMutuallyExclusiveGroup: !widget.multiple ? true : null,
            label: item.label,
          ),
          builder: (context, states) => Opacity(
            opacity: look.itemOpacity(
              states: {if (isDisabled) LookState.disabled},
            ),
            child: _itemVisual(look, item, isSelected, height, minWidth),
          ),
        ),
      ),
    );

    if (widget.stretch) {
      result = Expanded(child: result);
    }

    return result;
  }

  Widget _itemVisual(
    ToggleGroupLook look,
    PmToggleGroupItem item,
    bool isSelected,
    double height,
    double? minWidth,
  ) {
    final inner = Container(
      constraints: BoxConstraints(minHeight: height, minWidth: minWidth ?? 0),
      padding: EdgeInsets.symmetric(horizontal: look.itemPaddingX()),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: _ItemContent(
          item: item,
          look: look,
          isSelected: isSelected,
          isMultiple: widget.multiple,
        ),
      ),
    );

    if (widget.multiple && isSelected) {
      return Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(
            child: Surface(
              radius: look.pillRadius(),
              fill: look.pillFill(),
              line: look.pillLine(),
              lineWidth: look.pillLineWidth(),
            ),
          ),
          inner,
        ],
      );
    }

    return inner;
  }
}

/// Handles pill layout: measures items after build and updates the pill position.
class _PillLayout extends StatefulWidget {
  const _PillLayout({
    super.key,
    required this.height,
    required this.look,
    required this.selectedIndex,
    required this.pillX,
    required this.pillWidth,
    required this.pillOpacity,
    required this.hadPill,
    required this.onHadPill,
    required this.isMultiple,
    required this.itemKeys,
    required this.child,
  });

  final double height;
  final ToggleGroupLook look;
  final int? selectedIndex;
  final MovingValue pillX;
  final MovingValue pillWidth;
  final MovingValue pillOpacity;
  final bool hadPill;
  final VoidCallback onHadPill;
  final bool isMultiple;
  final List<GlobalKey> itemKeys;
  final Widget child;

  @override
  State<_PillLayout> createState() => _PillLayoutState();
}

class _PillLayoutState extends State<_PillLayout> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measure();
    });
  }

  @override
  void didUpdateWidget(_PillLayout before) {
    super.didUpdateWidget(before);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measure();
    });
  }

  void _measure() {
    if (widget.isMultiple) return;
    final selected = widget.selectedIndex;
    if (selected == null) {
      if (widget.hadPill) {
        widget.pillOpacity.to(0, ToggleGroupLook.pillOpacityMotion.transition!);
      }
      return;
    }

    final itemKey = widget.itemKeys[selected];
    final itemBox = itemKey.currentContext?.findRenderObject() as RenderBox?;
    final listBox = context.findRenderObject() as RenderBox?;
    if (itemBox == null ||
        listBox == null ||
        !itemBox.attached ||
        !listBox.attached)
      return;
    final offset = itemBox.localToGlobal(Offset.zero, ancestor: listBox);
    final x = offset.dx;
    final w = itemBox.size.width;

    if (!widget.hadPill) {
      widget.pillX.jump(x);
      widget.pillWidth.jump(w);
      widget.pillOpacity.to(1, ToggleGroupLook.pillOpacityMotion.transition!);
      widget.onHadPill();
    } else {
      widget.pillX.to(x, ToggleGroupLook.pillXMotion.transition!);
      widget.pillWidth.to(w, ToggleGroupLook.pillXMotion.transition!);
      if (widget.pillOpacity.value < 1) {
        widget.pillOpacity.to(1, ToggleGroupLook.pillOpacityMotion.transition!);
      }
      widget.onHadPill();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.isMultiple) {
      return SizedBox(height: widget.height, child: widget.child);
    }

    return SizedBox(
      height: widget.height,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          widget.child,
          // The pill behind the selected item.
          AnimatedBuilder(
            animation: Listenable.merge([
              widget.pillX,
              widget.pillWidth,
              widget.pillOpacity,
            ]),
            builder: (context, _) {
              final opacity = widget.pillOpacity.value.clamp(0.0, 1.0);
              if (opacity == 0 || widget.pillWidth.value <= 0) {
                return const SizedBox.shrink();
              }
              return Positioned(
                left: widget.pillX.value,
                width: widget.pillWidth.value,
                top: 0,
                bottom: 0,
                child: IgnorePointer(
                  child: Opacity(
                    opacity: opacity,
                    child: Part(
                      'pill',
                      child: Surface(
                        radius: widget.look.pillRadius(),
                        fill: widget.look.pillFill(),
                        line: widget.look.pillLine(),
                        lineWidth: widget.look.pillLineWidth(),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _ItemContent extends StatefulWidget {
  const _ItemContent({
    required this.item,
    required this.look,
    required this.isSelected,
    required this.isMultiple,
  });

  final PmToggleGroupItem item;
  final ToggleGroupLook look;
  final bool isSelected;
  final bool isMultiple;

  @override
  State<_ItemContent> createState() => _ItemContentState();
}

class _ItemContentState extends State<_ItemContent>
    with SingleTickerProviderStateMixin {
  late final _color = MovingColor(this);

  @override
  void dispose() {
    _color.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final look = widget.look;
    final choices = {if (widget.isSelected) LookChoice.selected};
    final color = look.itemColor(choices: choices, states: const {});
    _color.to(
      color,
      ToggleGroupLook.itemColorMotion.transition!,
      colors: PmTheme.of(context).colors,
    );
    final text = look.itemText();
    final showLabel = !widget.item.labelHidden;
    return AnimatedBuilder(
      animation: _color,
      builder: (context, _) => DefaultTextStyle(
        style: text.style.copyWith(color: _color.value),
        child: IconTheme.merge(
          data: IconThemeData(color: _color.value),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.item.icon != null)
                Padding(
                  padding: EdgeInsetsDirectional.only(
                    end: showLabel ? look.itemGap() : 0,
                  ),
                  child: Part(
                    'icon',
                    child: IconTheme.merge(
                      data: IconThemeData(size: look.iconSize()),
                      child: SizedBox.square(
                        dimension: look.iconSize(),
                        child: FittedBox(child: widget.item.icon),
                      ),
                    ),
                  ),
                ),
              if (showLabel) Flexible(child: CutText(widget.item.label)),
            ],
          ),
        ),
      ),
    );
  }
}
