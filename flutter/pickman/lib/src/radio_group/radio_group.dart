import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/choice_row.dart';
import '../shared/entry_places.dart';
import '../shared/entry_report.dart';
import '../shared/field_scope.dart';
import '../shared/group_focus.dart';
import '../shared/label_name.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../theme/theme.dart';
import 'dot.dart';
import 'look.g.dart';

/// One choice of a few, all visible, as in
/// ```dart
/// PmRadioGroup(
///   label: 'Speed',
///   items: [
///     PmRadioGroupItem(value: 'quick', label: 'Quick'),
///     PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
///   ],
///   value: speed,
///   onValueChange: (value) => setState(() => speed = value),
/// )
/// ```
class PmRadioGroup extends StatefulWidget {
  const PmRadioGroup({
    super.key,
    this.label,
    required this.items,
    this.value,
    this.onValueChange,
    this.invalid = RadioGroupDefaults.invalid,
    this.disabled = RadioGroupDefaults.disabled,
    this.focusNode,
  });

  /// The group's name. Required outside a Field; a Field provides it.
  final String? label;

  final List<PmRadioGroupItem> items;

  /// The value of the chosen item, or null.
  final String? value;

  /// Is told the new value when the user changes it.
  final ValueChanged<String>? onValueChange;

  final bool invalid;

  final bool disabled;

  /// The focus of the group. When it gets the focus, the item that Tab would reach takes it.
  final FocusNode? focusNode;

  @override
  State<PmRadioGroup> createState() => _PmRadioGroupState();
}

class _PmRadioGroupState extends State<PmRadioGroup> {
  /// Where the rings stand, for the dot.
  final _rings = EntryPlaces();

  @override
  void dispose() {
    _rings.dispose();
    super.dispose();
  }

  /// The index of the chosen item. Of two items with one value the first counts.
  int? get _chosen {
    final value = widget.value;
    if (value == null) return null;
    final at = widget.items.indexWhere((item) => item.value == value);
    return at < 0 ? null : at;
  }

  void _choose(int index) {
    final PmRadioGroupItem(:value) = widget.items[index];
    if (value != widget.value) widget.onValueChange?.call(value);
  }

  void _report(String? name) {
    final values = [for (final item in widget.items) item.value];
    reportNoName(
      'PmRadioGroup of ${[for (final value in values) '"$value"'].join(', ')}',
      name,
      widget.focusNode,
    );
    reportEntries('PmRadioGroup "$name"', values, chosen: [?widget.value]);
  }

  @override
  Widget build(BuildContext context) {
    final PmRadioGroup(:items, :disabled) = widget;
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = RadioGroupLook(theme.colors, theme.text, theme.iconScale);
    final name = field.label ?? widget.label;
    final isDisabled = disabled || field.disabled;
    final isInvalid = widget.invalid || field.error != null;
    final chosen = _chosen;
    final entries = groupEntries([
      for (final PmRadioGroupItem(:value, :disabled) in items)
        (value: value, disabled: isDisabled || disabled),
    ]);
    if (kDebugMode) _report(name);

    // Where a parent stretches the group, its items keep their width.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: TakesFieldLabel(
        isRadioGroup: true,
        child: LabelNameBuilder(
          control: widget.focusNode,
          builder: (context, label) => Semantics.fromProperties(
            container: true,
            explicitChildNodes: true,
            properties: SemanticsProperties(
              role: SemanticsRole.radioGroup,
              label: label ?? name,
              hint: field.hint,
              enabled: !isDisabled,
              isRequired: field.required ? true : null,
              validationResult: isInvalid
                  ? SemanticsValidationResult.invalid
                  : SemanticsValidationResult.none,
            ),
            child: GroupFocus(
              entries: entries,
              direction: GroupDirection.both,
              chosen: [if (chosen != null) entries[chosen].id],
              focusNode: widget.focusNode,
              onMove: _choose,
              builder: (context, group) => Opacity(
                opacity: look.listOpacity(
                  // A Field dims all that stands in it.
                  states: {if (disabled && !field.disabled) LookState.disabled},
                ),
                child: Part(
                  'list',
                  child: Stack(
                    children: [
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: look.listGap(),
                        children: [
                          for (final (index, (:id, disabled: _))
                              in entries.indexed)
                            KeyedSubtree(
                              // What belongs to an item goes with it into another order.
                              key: ValueKey(id),
                              child: _item(
                                look,
                                index,
                                id,
                                isDisabled: isDisabled,
                                isInvalid: isInvalid,
                                focusNode: group.nodes[id]!,
                              ),
                            ),
                        ],
                      ),
                      Positioned.fill(
                        child: Part(
                          'dot',
                          child: Dot(
                            places: _rings,
                            at: chosen == null ? null : entries[chosen].id,
                            size: look.dotSize(),
                            color: look.dotFill(),
                            opacity: chosen == null
                                ? 1
                                : _dimmed(look, chosen, isDisabled),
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
    );
  }

  /// The opacity of one item. While the whole group is disabled, the list is dimmed already.
  double _dimmed(RadioGroupLook look, int index, bool isGroupDisabled) =>
      look.itemOpacity(
        states: {
          if (widget.items[index].disabled && !isGroupDisabled)
            LookState.disabled,
        },
      );

  Widget _item(
    RadioGroupLook look,
    int index,
    Object id, {
    required bool isDisabled,
    required bool isInvalid,
    required FocusNode focusNode,
  }) {
    final PmRadioGroupItem(:value, :label, :description, :disabled) =
        widget.items[index];
    final isChosen = index == _chosen;
    return Pressable(
      least: look.pressArea(),
      disabled: isDisabled || disabled,
      focusNode: focusNode,
      keys: const [LogicalKeyboardKey.space],
      onPress: () => _choose(index),
      semantics: SemanticsProperties(
        checked: isChosen,
        inMutuallyExclusiveGroup: true,
        label: label,
        hint: description,
      ),
      builder: (context, states) => Part(
        'item/$value',
        child: Opacity(
          opacity: _dimmed(look, index, isDisabled),
          child: ChoiceRow(
            height: look.itemHeight(),
            gap: look.itemGap(),
            textsGap: look.textsGap(),
            entry: '/$value',
            markHeight: look.ringHeight(),
            mark: Part(
              'ring/$value',
              child: PressScale(
                scale: look.ringScale(states: states),
                motion: RadioGroupLook.ringScaleMotion,
                child: Surface(
                  radius: look.ringRadius(),
                  line: look.ringLine(
                    states: {if (isInvalid) LookState.error},
                    choices: {if (isChosen) LookChoice.selected},
                  ),
                  lineMotion: RadioGroupLook.ringLineMotion.transition,
                  lineWidth: look.ringLineWidth(),
                  ring: look.ringRing(states: states),
                  ringWidth: look.ringRingWidth(),
                  ringGap: look.ringRingGap(),
                  child: EntryPlace(
                    places: _rings,
                    id: id,
                    child: SizedBox(
                      width: look.ringWidth(),
                      height: look.ringHeight(),
                    ),
                  ),
                ),
              ),
            ),
            label: (
              text: label,
              style: look.labelText(),
              color: look.labelColor(),
            ),
            description: description == null
                ? null
                : (
                    text: description,
                    style: look.descriptionText(),
                    color: look.descriptionColor(),
                  ),
          ),
        ),
      ),
    );
  }
}
