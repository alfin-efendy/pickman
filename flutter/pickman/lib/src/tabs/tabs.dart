import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/cut_text.dart';
import '../shared/entry_places.dart';
import '../shared/entry_report.dart';
import '../shared/group_focus.dart';
import '../shared/icon_copy.dart';
import '../shared/icon_slot.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/pill.dart';
import '../shared/press.dart';
import '../shared/scroll_row.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import '../tokens/tokens.dart';
import 'look.g.dart';

/// Between the list and the panel. The contract names no distance and leaves it to each platform. This is
/// the one between the tabs and the first card in `mockups/settings-phone.png`, and it keeps the press
/// area of a control at the top of the panel away from that of the tabs.
final _panelGap = PmSpace.base.s16;

/// Switches between parts of one page, as in:
/// ```dart
/// PmTabs(
///   label: 'Settings',
///   items: [
///     PmTabsItem(value: 'general', label: 'General', content: GeneralPanel()),
///     PmTabsItem(value: 'model', label: 'Model', content: ModelPanel()),
///     PmTabsItem(value: 'permissions', label: 'Permissions', content: PermissionsPanel()),
///   ],
///   value: chosen,
///   onValueChange: (value) => setState(() => chosen = value),
/// )
/// ```
class PmTabs extends StatefulWidget {
  const PmTabs({
    super.key,
    required this.label,
    required this.items,
    this.value,
    this.onValueChange,
    this.variant = TabsDefaults.variant,
    this.stretch = TabsDefaults.stretch,
  });

  /// Name of the list, announced only.
  final String label;

  final List<PmTabsItem> items;

  /// The value of the chosen tab. Without one the first tab is chosen, and no event fires.
  final String? value;

  final ValueChanged<String>? onValueChange;

  final PmTabsVariant variant;

  /// All tabs equally wide.
  final bool stretch;

  @override
  State<PmTabs> createState() => _PmTabsState();
}

class _PmTabsState extends State<PmTabs> {
  final _places = EntryPlaces();
  final _icons = EntryPlaces();

  @override
  void dispose() {
    _places.dispose();
    _icons.dispose();
    super.dispose();
  }

  /// The index of the chosen tab: the first one without a value, and null when no tab has the value. Of
  /// two tabs with one value the first counts.
  int? get _chosen {
    final value = widget.value;
    final at = value == null
        ? 0
        : widget.items.indexWhere((item) => item.value == value);
    return at < 0 || at >= widget.items.length ? null : at;
  }

  void _choose(int index) {
    final PmTabsItem(:value) = widget.items[index];
    final chosen = _chosen;
    if (chosen == null || value != widget.items[chosen].value) {
      widget.onValueChange?.call(value);
    }
  }

  @override
  Widget build(BuildContext context) {
    final PmTabs(:items, :label, :variant, :stretch) = widget;
    final theme = PmTheme.of(context);
    final look = TabsLook(theme.colors, theme.text, theme.iconScale);
    final chosen = _chosen;
    if (kDebugMode) {
      reportEntries(
        'PmTabs "$label"',
        [for (final item in items) item.value],
        chosen: [?widget.value],
      );
    }

    final entries = groupEntries([
      for (final PmTabsItem(:value, :disabled) in items)
        (value: value, disabled: disabled),
    ]);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // The panel is as wide as the parent allows, and the list as wide as its tabs.
        Align(
          alignment: AlignmentDirectional.centerStart,
          heightFactor: 1,
          child: GroupFocus(
            entries: entries,
            direction: GroupDirection.row,
            chosen: [if (chosen != null) entries[chosen].id],
            onMove: _choose,
            builder: (context, group) =>
                Part('list', child: _list(look, chosen, entries, group)),
          ),
        ),
        if (chosen != null) ...[
          SizedBox(height: _panelGap),
          Part(
            'panel/${items[chosen].value}',
            child: _Panel(
              look: look,
              value: items[chosen].value,
              label: items[chosen].label,
              child: items[chosen].content,
            ),
          ),
        ],
      ],
    );
  }

  Widget _list(
    TabsLook look,
    int? chosen,
    List<GroupEntry> entries,
    GroupState group,
  ) {
    final PmTabs(:label, :variant, :stretch) = widget;
    final lineFill = look.listLineFill(variant: variant);
    return Surface(
      radius: look.listRadius(variant: variant),
      fill: look.listFill(variant: variant),
      child: Stack(
        children: [
          if (lineFill != null)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              height: look.listLineHeight(variant: variant),
              child: IgnorePointer(
                child: Part('listLine', child: ColoredBox(color: lineFill)),
              ),
            ),
          ScrollRow(
            places: _places,
            inView: group.inView,
            share: stretch,
            padding: EdgeInsets.symmetric(
              horizontal: look.listPaddingX(variant: variant),
              vertical: look.listPaddingY(variant: variant),
            ),
            radius: look.listRadius(variant: variant),
            reach: (look.pressArea() - look.tabHeight(variant: variant)) / 2,
            ringRadius: look.tabRadius(variant: variant),
            ringWidth: look.tabRingWidth(),
            ringGap: look.tabRingGap(),
            child: Stack(
              children: [
                // Flutter allows nothing but tabs in a list of tabs, so it stands inside of what
                // scrolls.
                Semantics(
                  container: true,
                  explicitChildNodes: true,
                  role: SemanticsRole.tabBar,
                  label: label,
                  child: _row(
                    look,
                    entries,
                    (index, id) => _tab(
                      look,
                      index,
                      id,
                      isChosen: index == chosen,
                      focusNode: group.nodes[id]!,
                    ),
                  ),
                ),
                Positioned.fill(child: _mark(look, chosen, entries)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// What marks the chosen tab: the pill with the texts in it, or the line below.
  Widget _mark(TabsLook look, int? chosen, List<GroupEntry> entries) {
    final PmTabs(:items, :variant) = widget;
    final at = chosen == null ? null : entries[chosen].id;
    final opacity = chosen == null ? 1.0 : _dimmed(look, chosen);
    return switch (variant) {
      PmTabsVariant.pill => Part(
        'pill',
        child: Pill(
          places: _places,
          at: at,
          radius: look.pillRadius(),
          fill: look.pillFill(variant: variant)!,
          line: look.pillLine(variant: variant),
          lineWidth: look.pillLineWidth(),
          opacity: opacity,
          ground: look.listFill(variant: variant),
          spring: TabsLook.pillXMotion.transition!,
          child: Part(
            'chosenText',
            child: _row(
              look,
              entries,
              (index, id) => ContentColor(
                color: look.chosenTextColor(variant: variant)!,
                style: look.chosenTextText().style,
                child: _TabText(
                  look,
                  items[index],
                  variant,
                  icon: (_) =>
                      IconCopy(icons: _icons, id: id, size: look.iconSize()),
                ),
              ),
            ),
          ),
        ),
      ),
      PmTabsVariant.line => Part(
        'mark',
        child: Pill(
          places: _places,
          at: at,
          radius: look.tabRadius(variant: variant),
          fill: look.markFill(variant: variant)!,
          thickness: look.markHeight(variant: variant),
          opacity: opacity,
          spring: TabsLook.markXMotion.transition!,
        ),
      ),
    };
  }

  /// The tabs beside each other, or their texts in the pill at the very same places.
  Widget _row(
    TabsLook look,
    List<GroupEntry> entries,
    Widget Function(int index, Object id) tab,
  ) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: look.listGap(variant: widget.variant),
    children: [
      for (final (index, (:id, disabled: _)) in entries.indexed)
        // What belongs to a tab goes with it into another order.
        if (widget.stretch)
          Expanded(key: ValueKey(id), child: tab(index, id))
        else
          KeyedSubtree(key: ValueKey(id), child: tab(index, id)),
    ],
  );

  double _dimmed(TabsLook look, int index) => look.tabOpacity(
    states: {if (widget.items[index].disabled) LookState.disabled},
  );

  Widget _tab(
    TabsLook look,
    int index,
    Object id, {
    required bool isChosen,
    required FocusNode focusNode,
  }) {
    final PmTabs(:items, :variant) = widget;
    final item = items[index];
    return Part(
      'tab/${item.value}',
      child: Pressable(
        least: look.pressArea(),
        disabled: item.disabled,
        focusNode: focusNode,
        onPress: () => _choose(index),
        semantics: SemanticsProperties(
          role: SemanticsRole.tab,
          selected: isChosen,
          label: item.label,
        ),
        builder: (context, states) => EntryPlace(
          places: _places,
          id: id,
          ring: look.tabRing(states: states),
          child: Opacity(
            opacity: _dimmed(look, index),
            child: ContentColor(
              color: look.tabColor(
                variant: variant,
                states: states,
                choices: {if (isChosen) LookChoice.selected},
              ),
              motion: TabsLook.tabColorMotion.transition,
              style: look.tabText().style,
              child: _TabText(
                look,
                item,
                variant,
                icon: (icon) => Part(
                  'icon/${item.value}',
                  child: IconSource(icons: _icons, id: id, child: icon),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The icon and the label of a tab in its room, in the colour around it.
class _TabText extends StatelessWidget {
  const _TabText(this.look, this.item, this.variant, {required this.icon});

  final TabsLook look;
  final PmTabsItem item;
  final PmTabsVariant variant;

  /// The icon in its room, or the copy of it in the pill.
  final Widget Function(Widget icon) icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(
        minHeight: look.tabHeight(variant: variant),
        // So that it has a press area of its own beside its neighbours.
        minWidth: look.pressArea(),
      ),
      padding: EdgeInsets.symmetric(
        horizontal: look.tabPaddingX(variant: variant),
      ),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: look.tabGap(),
          children: [
            if (item.icon case final own?)
              icon(IconSlot(own, size: look.iconSize())),
            Flexible(child: CutText(item.label)),
          ],
        ),
      ),
    );
  }
}

/// The panel of the chosen tab. Another [value] enters from below. It takes the focus when nothing in it
/// can, and shows the focus line then.
class _Panel extends StatefulWidget {
  const _Panel({
    required this.look,
    required this.value,
    required this.label,
    required this.child,
  });

  final TabsLook look;
  final String value;

  /// Of its tab, which gives it its name.
  final String label;

  final Widget? child;

  @override
  State<_Panel> createState() => _PanelState();
}

class _PanelState extends State<_Panel>
    with TickerProviderStateMixin, FocusFromKey {
  static final _fade = TabsLook.panelOpacityMotion;
  static final _way = TabsLook.panelYMotion;

  late final _opacity = MovingValue(this, _fade.to!, MovingKind.look);
  late final _y = MovingValue(this, _way.to!, MovingKind.place);
  late final _focus = _PanelFocus()..addListener(_focusChanged);
  var _hasFocus = false;

  /// Whether Tab reaches the panel itself, and nothing in it.
  var _isStop = false;

  @override
  void initState() {
    super.initState();
    _lookAfterFrame();
  }

  @override
  void didUpdateWidget(_Panel before) {
    super.didUpdateWidget(before);
    _lookAfterFrame();
    if (before.value == widget.value) return;
    _opacity
      ..jump(_fade.from!)
      ..to(_fade.to!, _fade.transition!);
    _y
      ..jump(_way.from!)
      ..to(_way.to!, _way.transition!);
  }

  @override
  void dispose() {
    _opacity.dispose();
    _y.dispose();
    _focus.dispose();
    super.dispose();
  }

  /// Only a content that stands in the tree tells whether it takes the focus. When the new one no longer
  /// holds what had it, the focus goes to the place that Tab reaches now.
  void _lookAfterFrame() {
    final hadFocus = _focus.hasFocus;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _look();
      final isLost = switch (FocusManager.instance.primaryFocus) {
        null || FocusScopeNode() => true,
        // A newly disabled control is still primary until Flutter applies the
        // pending focus change. Keep focus in this panel rather than returning
        // to the last control outside it.
        final now => _focus.hasFocus && !now.canRequestFocus,
      };
      if (!hadFocus || !isLost) return;
      final next = _isStop ? _focus : _focus.traversalDescendants.firstOrNull;
      next?.requestFocus();
    });
  }

  void _look() {
    final isStop = _focus.canRequestFocus;
    if (isStop != _isStop) setState(() => _isStop = isStop);
  }

  void _focusChanged() {
    if (mounted) _look();
    // Of the panel itself, and not of something in it.
    final has = _focus.hasPrimaryFocus;
    if (has == _hasFocus || !mounted) return;
    _hasFocus = has;
    changeFocus(has);
  }

  @override
  Widget build(BuildContext context) {
    _y.reduced = PmTheme.of(context).reduced;
    final look = widget.look;
    final states = {if (isFocusedByKey) LookState.focus};
    return AnimatedBuilder(
      animation: Listenable.merge([_opacity, _y]),
      builder: (context, child) => Opacity(
        opacity: _opacity.value,
        child: Transform.translate(offset: Offset(0, _y.value), child: child),
      ),
      child: Semantics(
        container: true,
        explicitChildNodes: true,
        role: SemanticsRole.tabPanel,
        label: widget.label,
        focusable: _isStop ? true : null,
        focused: _isStop ? _hasFocus : null,
        child: Focus(
          focusNode: _focus,
          includeSemantics: false,
          child: Surface(
            radius: 0,
            ring: look.panelRing(states: states),
            ringWidth: look.panelRingWidth(),
            ringGap: look.panelRingGap(),
            child: KeyedSubtree(
              key: ValueKey(widget.value),
              child: widget.child ?? const SizedBox.shrink(),
            ),
          ),
        ),
      ),
    );
  }
}

/// Tab only reaches the panel itself while it reaches nothing inside.
class _PanelFocus extends FocusNode {
  @override
  bool get canRequestFocus =>
      super.canRequestFocus && traversalDescendants.isEmpty;
}
