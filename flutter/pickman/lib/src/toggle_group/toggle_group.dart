import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/cut_text.dart';
import '../shared/entry_places.dart';
import '../shared/entry_report.dart';
import '../shared/field_scope.dart';
import '../shared/group_focus.dart';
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

  @override
  void dispose() {
    _places.dispose();
    super.dispose();
  }

  /// The index of the chosen item, or of the first of several. Of two items with one value the first
  /// counts.
  int? get _chosen {
    final value = widget.multiple ? widget.values : [?widget.value];
    final at = widget.items.indexWhere((item) => value.contains(item.value));
    return at < 0 ? null : at;
  }

  bool _isChosen(int index) => widget.multiple
      ? widget.values.contains(widget.items[index].value)
      : index == _chosen;

  /// A press on an item, or Space and Enter.
  void _press(int index) {
    final PmToggleGroupItem(:value) = widget.items[index];
    if (!widget.multiple) return _choose(index);
    final isIn = widget.values.contains(value);
    widget.onValuesChange?.call([
      for (final item in widget.items)
        if (item.value == value ? !isIn : widget.values.contains(item.value))
          item.value,
    ]);
  }

  void _choose(int index) {
    if (_isChosen(index)) return;
    widget.onValueChange?.call(widget.items[index].value);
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
    final chosen = _chosen;
    if (kDebugMode) _report(name);

    // Where a parent stretches the group, its list keeps its width.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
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
            length: items.length,
            direction: GroupDirection.row,
            chosen: chosen,
            remembers: multiple,
            isDisabled: (index) => isDisabled || items[index].disabled,
            focusNode: widget.focusNode,
            onMove: multiple ? (_) {} : _choose,
            builder: (context, entries) => Opacity(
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
                    inView: entries.focused ?? (multiple ? null : chosen),
                    hasFocus: entries.focused != null,
                    isFixed: stretch,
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
                        _row(look, [
                          for (var index = 0; index < items.length; index++)
                            _item(
                              look,
                              index,
                              isDisabled: isDisabled,
                              focusNode: entries.nodes[index],
                            ),
                        ]),
                        if (!multiple)
                          Positioned.fill(
                            child: Part(
                              'pill',
                              child: Pill(
                                places: _places,
                                at: chosen,
                                radius: look.pillRadius(),
                                fill: look.pillFill(),
                                line: look.pillLine(),
                                lineWidth: look.pillLineWidth(),
                                opacity: chosen == null
                                    ? 1
                                    : _dimmed(look, chosen, isDisabled),
                                ground: look.listFill(),
                                spring: ToggleGroupLook.pillXMotion.transition!,
                                fade: ToggleGroupLook
                                    .pillOpacityMotion
                                    .transition,
                                child: Part(
                                  'chosenText',
                                  child: _row(look, [
                                    for (final item in items)
                                      _chosenText(look, item),
                                  ]),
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
    );
  }

  /// The items beside each other, or their texts in the pill at the very same places.
  Widget _row(ToggleGroupLook look, List<Widget> items) => Row(
    mainAxisSize: widget.stretch ? MainAxisSize.max : MainAxisSize.min,
    spacing: look.listGap(),
    children: [
      for (final item in items) widget.stretch ? Expanded(child: item) : item,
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
    int index, {
    required bool isDisabled,
    required FocusNode focusNode,
  }) {
    final PmToggleGroup(:items, :multiple) = widget;
    final item = items[index];
    final isChosen = _isChosen(index);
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
              child: _ItemText(look, item, iconPart: 'icon/${item.value}'),
            ),
          );
          return EntryPlace(
            places: _places,
            index: index,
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
                            child: _chosenText(look, item),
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

  Widget _chosenText(ToggleGroupLook look, PmToggleGroupItem item) =>
      ContentColor(
        color: look.chosenTextColor(),
        style: look.chosenTextText().style,
        child: _ItemText(look, item),
      );
}

/// The icon and the label of an item in its room, in the colour around it.
class _ItemText extends StatelessWidget {
  const _ItemText(this.look, this.item, {this.iconPart});

  final ToggleGroupLook look;
  final PmToggleGroupItem item;

  /// The name of the icon as a part. The copy in the pill is none.
  final String? iconPart;

  @override
  Widget build(BuildContext context) {
    final PmToggleGroupItem(:label, :icon, :labelHidden) = item;
    return Container(
      constraints: BoxConstraints(
        minHeight: look.itemHeight(),
        minWidth: look.itemMinWidth(labelHidden: labelHidden) ?? 0,
      ),
      padding: EdgeInsets.symmetric(horizontal: look.itemPaddingX()),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: look.itemGap(),
          children: [
            if (icon != null)
              if (iconPart case final part?)
                Part(part, child: IconSlot(icon, size: look.iconSize()))
              else
                IconSlot(icon, size: look.iconSize()),
            if (!labelHidden) Flexible(child: CutText(label)),
          ],
        ),
      ),
    );
  }
}
