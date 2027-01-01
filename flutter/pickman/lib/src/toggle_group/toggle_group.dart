import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/cut_text.dart';
import '../shared/entry_places.dart';
import '../shared/entry_report.dart';
import '../shared/field_scope.dart';
import '../shared/group_focus.dart';
import '../shared/icon_copy.dart';
import '../shared/icon_slot.dart';
import '../shared/label_name.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/pill.dart';
import '../shared/press.dart';
import '../shared/scroll_row.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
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

  /// The focus of the group. When it gets the focus, the item that Tab would reach takes it.
  final FocusNode? focusNode;

  @override
  State<PmToggleGroup> createState() => _PmToggleGroupState();
}

class _PmToggleGroupState extends State<PmToggleGroup> {
  final _places = EntryPlaces();
  final _icons = EntryPlaces();

  @override
  void dispose() {
    _places.dispose();
    _icons.dispose();
    super.dispose();
  }

  /// The chosen values that an item has, in the order of the items. Of two items with one value the first
  /// counts, so each stands here once.
  Set<String> get _chosen {
    final asked = widget.multiple ? widget.values : [?widget.value];
    return {
      for (final PmToggleGroupItem(:value) in widget.items)
        if (asked.contains(value)) value,
    };
  }

  /// A press on an item, or Space and Enter.
  void _press(int index) {
    if (!widget.multiple) return _choose(index);
    final PmToggleGroupItem(:value) = widget.items[index];
    final before = _chosen;
    widget.onValuesChange?.call([
      for (final one in {for (final item in widget.items) item.value})
        if (before.contains(one) != (one == value)) one,
    ]);
  }

  void _choose(int index) {
    final PmToggleGroupItem(:value) = widget.items[index];
    if (value != widget.value) widget.onValueChange?.call(value);
  }

  void _report(String? name) {
    final values = [for (final item in widget.items) item.value];
    reportNoName(
      'PmToggleGroup of ${[for (final value in values) '"$value"'].join(', ')}',
      name,
      widget.focusNode,
    );
    final place = 'PmToggleGroup "$name"';
    reportEntries(
      place,
      values,
      chosen: widget.multiple ? widget.values : [?widget.value],
    );
    for (final item in widget.items) {
      if (item.labelHidden && item.icon == null) {
        report(
          '$place, item "${item.label}"',
          'labelHidden is true and there is no icon.',
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final PmToggleGroup(:items, :multiple, :disabled, :stretch) = widget;
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = ToggleGroupLook(theme.colors, theme.text, theme.iconScale);
    final name = field.label ?? widget.label;
    final isDisabled = disabled || field.disabled;
    final entries = groupEntries([
      for (final PmToggleGroupItem(:value, :disabled) in items)
        (value: value, disabled: isDisabled || disabled),
    ]);
    final chosen = [for (final value in _chosen) entryWith(value)];
    final chosenAt = multiple || chosen.isEmpty
        ? null
        : entries.indexWhere((entry) => entry.id == chosen.single);
    if (kDebugMode) _report(name);

    // Where a parent stretches the group, its list keeps its width.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: TakesFieldLabel(
        child: LabelNameBuilder(
          control: widget.focusNode,
          builder: (context, label) => Semantics.fromProperties(
            container: true,
            explicitChildNodes: true,
            properties: SemanticsProperties(
              role: multiple ? null : SemanticsRole.radioGroup,
              label: label ?? name,
              hint: field.hint,
              enabled: !isDisabled,
              isRequired: field.required ? true : null,
              validationResult: field.validation,
            ),
            child: GroupFocus(
              entries: entries,
              direction: GroupDirection.row,
              chosen: chosen,
              remembers: multiple,
              focusNode: widget.focusNode,
              onMove: multiple ? (_) {} : _choose,
              builder: (context, group) => Opacity(
                opacity: look.listOpacity(
                  // A Field dims all that stands in it.
                  states: {if (disabled && !field.disabled) LookState.disabled},
                ),
                child: Part(
                  'list',
                  child: Surface(
                    radius: look.listRadius(),
                    fill: look.listFill(),
                    child: ScrollRow(
                      places: _places,
                      inView: group.inView,
                      share: stretch,
                      padding: EdgeInsets.symmetric(
                        horizontal: look.listPaddingX(),
                        vertical: look.listPaddingY(),
                      ),
                      radius: look.listRadius(),
                      reach: (look.pressArea() - look.itemHeight()) / 2,
                      ringRadius: look.itemRadius(),
                      ringWidth: look.itemRingWidth(),
                      ringGap: look.itemRingGap(),
                      child: Stack(
                        children: [
                          _row(
                            look,
                            entries,
                            (index, id) => _item(
                              look,
                              index,
                              id,
                              isChosen: chosen.contains(id),
                              isDisabled: isDisabled,
                              focusNode: group.nodes[id]!,
                            ),
                          ),
                          if (!multiple)
                            Positioned.fill(
                              child: Part(
                                'pill',
                                child: Pill(
                                  places: _places,
                                  at: chosen.firstOrNull,
                                  radius: look.pillRadius(),
                                  fill: look.pillFill(),
                                  line: look.pillLine(),
                                  lineWidth: look.pillLineWidth(),
                                  opacity: chosenAt == null
                                      ? 1
                                      : _dimmed(look, chosenAt, isDisabled),
                                  ground: look.listFill(),
                                  spring:
                                      ToggleGroupLook.pillXMotion.transition!,
                                  fade: ToggleGroupLook
                                      .pillOpacityMotion
                                      .transition,
                                  child: Part(
                                    'chosenText',
                                    child: _row(
                                      look,
                                      entries,
                                      (index, id) =>
                                          _chosenText(look, items[index], id),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// The items beside each other, or their texts in the pill at the very same places.
  Widget _row(
    ToggleGroupLook look,
    List<GroupEntry> entries,
    Widget Function(int index, Object id) item,
  ) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: look.listGap(),
    children: [
      for (final (index, (:id, disabled: _)) in entries.indexed)
        // What belongs to an item goes with it into another order.
        if (widget.stretch)
          Expanded(key: ValueKey(id), child: item(index, id))
        else
          KeyedSubtree(key: ValueKey(id), child: item(index, id)),
    ],
  );

  /// The opacity of one item. While the whole group is disabled, the list is dimmed already.
  double _dimmed(ToggleGroupLook look, int index, bool isGroupDisabled) =>
      look.itemOpacity(
        states: {
          if (widget.items[index].disabled && !isGroupDisabled)
            LookState.disabled,
        },
      );

  Widget _item(
    ToggleGroupLook look,
    int index,
    Object id, {
    required bool isChosen,
    required bool isDisabled,
    required FocusNode focusNode,
  }) {
    final PmToggleGroup(:items, :multiple) = widget;
    final item = items[index];
    final opacity = _dimmed(look, index, isDisabled);
    return Part(
      'item/${item.value}',
      child: Pressable(
        least: look.pressArea(),
        disabled: isDisabled || item.disabled,
        focusNode: focusNode,
        onPress: () => _press(index),
        semantics: multiple
            ? SemanticsProperties(
                button: true,
                selected: isChosen,
                label: item.label,
              )
            : SemanticsProperties(
                checked: isChosen,
                inMutuallyExclusiveGroup: true,
                label: item.label,
              ),
        builder: (context, states) {
          final text = Opacity(
            opacity: opacity,
            child: ContentColor(
              color: look.itemColor(states: states),
              motion: ToggleGroupLook.itemColorMotion.transition,
              style: look.itemText().style,
              child: _ItemText(
                look,
                item,
                icon: (icon) => Part(
                  'icon/${item.value}',
                  child: IconSource(icons: _icons, id: id, child: icon),
                ),
              ),
            ),
          );
          return EntryPlace(
            places: _places,
            id: id,
            ring: look.itemRing(states: states),
            child: multiple
                ? Stack(
                    fit: StackFit.passthrough,
                    children: [
                      text,
                      Positioned.fill(
                        child: Part(
                          'pill/${item.value}',
                          child: Pill.own(
                            isThere: isChosen,
                            radius: look.pillRadius(),
                            fill: look.pillFill(),
                            line: look.pillLine(),
                            lineWidth: look.pillLineWidth(),
                            opacity: opacity,
                            ground: look.listFill(),
                            fade: ToggleGroupLook.pillOpacityMotion.transition!,
                            child: Part(
                              'chosenText/${item.value}',
                              child: _chosenText(look, item, id),
                            ),
                          ),
                        ),
                      ),
                    ],
                  )
                : text,
          );
        },
      ),
    );
  }

  Widget _chosenText(ToggleGroupLook look, PmToggleGroupItem item, Object id) =>
      ContentColor(
        color: look.chosenTextColor(),
        style: look.chosenTextText().style,
        child: _ItemText(
          look,
          item,
          icon: (_) => IconCopy(icons: _icons, id: id, size: look.iconSize()),
        ),
      );
}

/// The icon and the label of an item in its room, in the colour around it.
class _ItemText extends StatelessWidget {
  const _ItemText(this.look, this.item, {required this.icon});

  final ToggleGroupLook look;
  final PmToggleGroupItem item;

  /// The icon in its room, or the copy of it in the pill.
  final Widget Function(Widget icon) icon;

  @override
  Widget build(BuildContext context) {
    final PmToggleGroupItem(:label, :labelHidden) = item;
    return Container(
      constraints: BoxConstraints(
        minHeight: look.itemHeight(),
        // So that it has a press area of its own beside its neighbours.
        minWidth: math.max(
          look.itemMinWidth(labelHidden: labelHidden) ?? 0,
          look.pressArea(),
        ),
      ),
      padding: EdgeInsets.symmetric(horizontal: look.itemPaddingX()),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: look.itemGap(),
          children: [
            if (item.icon case final own?)
              icon(IconSlot(own, size: look.iconSize())),
            if (!labelHidden) Flexible(child: CutText(label)),
          ],
        ),
      ),
    );
  }
}
