import 'dart:ui';

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../behavior/spring.dart';
import '../shared/cut_text.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/scroll_row.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/press_reach.dart';
import '../theme/theme.dart';
import '../tokens/tokens.dart';
import 'look.g.dart';

/// Switches between parts of one page, as in:
/// ```dart
/// PmTabs(
///   label: 'Settings',
///   items: [
///     PmTabsItem(value: 'general', label: 'General', content: GeneralPanel()),
///     PmTabsItem(value: 'model', label: 'Model', content: ModelPanel()),
///     PmTabsItem(value: 'keys', label: 'Keys', content: KeysPanel()),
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

  /// The value of the chosen tab. Defaults to the first item.
  final String? value;

  final ValueChanged<String>? onValueChange;

  final PmTabsVariant variant;

  /// All tabs equally wide.
  final bool stretch;

  @override
  State<PmTabs> createState() => _PmTabsState();
}

class _PmTabsState extends State<PmTabs> with TickerProviderStateMixin {
  /// Focus nodes for each tab.
  List<FocusNode> _tabFocuses = [];

  /// Keys to track the layout of each tab, for mark positioning.
  List<GlobalKey> _tabKeys = [];

  /// The index of the tab that last had the focus.
  int? _lastFocused;

  /// The panel focus node, for Tab from the list.
  final _panelFocus = FocusNode();

  /// The panel opacity, for the enter animation.
  late final _panelOpacity = MovingValue(this, 1, MovingKind.look);

  /// The panel Y offset, for the enter animation.
  late final _panelY = MovingValue(this, 0, MovingKind.place);

  /// The value shown by the panel now. Changes at once when the choice changes.
  String? _panelValue;

  /// Whether this is the first build: skip the panel animation.
  var _first = true;

  @override
  void initState() {
    super.initState();
    _syncFocuses();
    _panelValue = _effectiveValue;
  }

  @override
  void didUpdateWidget(PmTabs before) {
    super.didUpdateWidget(before);
    if (before.items.length != widget.items.length) _syncFocuses();
    final chosen = _effectiveValue;
    if (chosen != _panelValue) {
      _panelValue = chosen;
      if (!_first) _animatePanel();
    }
  }

  void _syncFocuses() {
    for (var i = widget.items.length; i < _tabFocuses.length; i++) {
      _tabFocuses[i]
        ..removeListener(_onFocusChanged)
        ..dispose();
    }
    _tabFocuses = [
      for (var i = 0; i < widget.items.length; i++)
        i < _tabFocuses.length
            ? _tabFocuses[i]
            : (FocusNode()..addListener(_onFocusChanged)),
    ];
    _tabKeys = [
      for (var i = 0; i < widget.items.length; i++)
        i < _tabKeys.length ? _tabKeys[i] : GlobalKey(),
    ];
  }

  void _onFocusChanged() {
    for (var i = 0; i < _tabFocuses.length; i++) {
      if (_tabFocuses[i].hasFocus) {
        setState(() => _lastFocused = i);
        return;
      }
    }
  }

  @override
  void dispose() {
    _panelOpacity.dispose();
    _panelY.dispose();
    _panelFocus.dispose();
    for (final focus in _tabFocuses) {
      focus
        ..removeListener(_onFocusChanged)
        ..dispose();
    }
    super.dispose();
  }

  /// The chosen value: the given one, or the first item.
  String? get _effectiveValue {
    if (widget.value != null) return widget.value;
    return widget.items.isNotEmpty ? widget.items.first.value : null;
  }

  int? get _selectedIndex {
    final value = _effectiveValue;
    if (value == null) return null;
    for (var i = 0; i < widget.items.length; i++) {
      if (widget.items[i].value == value) return i;
    }
    return null;
  }

  bool _isItemDisabled(int index) => widget.items[index].disabled;

  void _choose(int index) {
    final item = widget.items[index];
    if (_effectiveValue == item.value) return;
    widget.onValueChange?.call(item.value);
  }

  void _onTabKey(int index, LogicalKeyboardKey key) {
    final next = nextInGroup(
      widget.items.length,
      index,
      key,
      _isItemDisabled,
      const GroupOptions(direction: GroupDirection.row, loop: true),
    );
    if (next == null) return;
    _tabFocuses[next].requestFocus();
    _lastFocused = next;
    _choose(next);
  }

  /// The index of the tab that Tab should land on.
  int? _tabTarget() {
    if (widget.items.every((item) => item.disabled)) return null;
    // Last focused, then selected, then first enabled.
    if (_lastFocused != null &&
        _lastFocused! < widget.items.length &&
        !_isItemDisabled(_lastFocused!)) {
      return _lastFocused;
    }
    final selected = _selectedIndex;
    if (selected != null && !_isItemDisabled(selected)) return selected;
    return nextInGroup(
      widget.items.length,
      null,
      LogicalKeyboardKey.home,
      _isItemDisabled,
    );
  }

  void _animatePanel() {
    _panelOpacity
      ..jump(TabsLook.panelOpacityMotion.from!)
      ..to(
        TabsLook.panelOpacityMotion.to!,
        TabsLook.panelOpacityMotion.transition!,
      );
    _panelY
      ..jump(TabsLook.panelYMotion.from!)
      ..to(TabsLook.panelYMotion.to!, TabsLook.panelYMotion.transition!);
  }

  String _slug(String value) => value
      .toLowerCase()
      .replaceAll(RegExp(r'[^\p{L}\p{N}]+', unicode: true), '-')
      .replaceAll(RegExp(r'^-|-$'), '');

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = TabsLook(theme.colors, theme.text, theme.iconScale);
    final variant = widget.variant;

    _panelOpacity.reduced = theme.reduced;
    _panelY.reduced = theme.reduced;

    final height = look.tabHeight(variant: variant);
    final tabTarget = _tabTarget();
    final selected = _selectedIndex;

    if (_first) {
      _first = false;
    }

    // Build the tab list.
    final tabs = <Widget>[];
    for (var i = 0; i < widget.items.length; i++) {
      tabs.add(_buildTab(context, i, look, height, variant, tabTarget));
    }

    final row = Row(
      mainAxisSize: widget.stretch ? MainAxisSize.max : MainAxisSize.min,
      children: tabs,
    );

    final listContent = _TabList(
      look: look,
      variant: variant,
      selectedIndex: selected,
      height: height,
      tabKeys: _tabKeys,
      child: row,
    );

    final listWrapped = _listWrap(look, variant, listContent);

    // The panel.
    final panelContent = _buildPanel(context, look);

    final tabList = Semantics.fromProperties(
      container: true,
      explicitChildNodes: true,
      properties: SemanticsProperties(
        role: SemanticsRole.tabBar,
        label: widget.label,
      ),
      child: listWrapped,
    );

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Focus(
          skipTraversal: true,
          canRequestFocus: false,
          onKeyEvent: (node, event) {
            if (event is! KeyDownEvent) return KeyEventResult.ignored;
            final key = event.logicalKey;
            // Find which tab has the focus.
            int? focused;
            for (var i = 0; i < _tabFocuses.length; i++) {
              if (_tabFocuses[i].hasFocus) {
                focused = i;
                break;
              }
            }
            if (focused == null) return KeyEventResult.ignored;
            if (key == LogicalKeyboardKey.arrowLeft ||
                key == LogicalKeyboardKey.arrowRight ||
                key == LogicalKeyboardKey.home ||
                key == LogicalKeyboardKey.end) {
              _onTabKey(focused, key);
              return KeyEventResult.handled;
            }
            return KeyEventResult.ignored;
          },
          child: widget.stretch ? tabList : ScrollRow(child: tabList),
        ),
        panelContent,
      ],
    );
  }

  Widget _listWrap(TabsLook look, PmTabsVariant variant, Widget child) {
    final fill = look.listFill(variant: variant);
    final line = look.listLineFill(variant: variant);
    final lineWidth = look.listLineHeight(variant: variant) ?? 0;
    final radius = look.listRadius(variant: variant);

    Widget content = Padding(
      padding: EdgeInsets.symmetric(
        horizontal: look.listPaddingX(variant: variant),
        vertical: look.listPaddingY(variant: variant),
      ),
      child: Part('list', child: child),
    );

    if (variant == PmTabsVariant.line) {
      // Line variant: a border along the lower edge only.
      return DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(color: line!, width: lineWidth),
          ),
        ),
        child: content,
      );
    }

    // Pill variant: surface with fill and radius.
    return Surface(radius: radius, fill: fill, child: content);
  }

  Widget _buildTab(
    BuildContext context,
    int index,
    TabsLook look,
    double height,
    PmTabsVariant variant,
    int? tabTarget,
  ) {
    final item = widget.items[index];
    final isDisabled = item.disabled;
    final isSelected = _effectiveValue == item.value;

    final partName = 'tab/${_slug(item.value)}';

    // Set skip traversal: only the tab target is in the Tab order.
    _tabFocuses[index].skipTraversal = isDisabled || index != tabTarget;

    Widget result = Part(
      partName,
      child: _TabButton(
        focusNode: _tabFocuses[index],
        isDisabled: isDisabled,
        isSelected: isSelected,
        label: item.label,
        onTap: () {
          if (!isDisabled) _choose(index);
        },
        child: SizedBox(
          key: _tabKeys[index],
          height: height,
          child: _TabContent(
            item: item,
            look: look,
            variant: variant,
            isSelected: isSelected,
            paddingX: look.tabPaddingX(variant: variant),
            gap: look.tabGap(),
          ),
        ),
      ),
    );

    if (widget.stretch) {
      result = Expanded(child: result);
    }

    return result;
  }

  Widget _buildPanel(BuildContext context, TabsLook look) {
    final chosen = _effectiveValue;
    if (chosen == null) return const SizedBox.shrink();

    final item = widget.items.cast<PmTabsItem?>().firstWhere(
      (item) => item!.value == chosen,
      orElse: () => null,
    );
    if (item == null) return const SizedBox.shrink();

    final panelName = 'panel/${_slug(item.value)}';

    return AnimatedBuilder(
      animation: Listenable.merge([_panelOpacity, _panelY]),
      builder: (context, child) {
        final opacity = clampDouble(_panelOpacity.value, 0, 1);
        return Opacity(
          opacity: opacity,
          child: Transform.translate(
            offset: Offset(0, _panelY.value),
            child: child,
          ),
        );
      },
      child: Part(
        panelName,
        child: _Panel(
          focusNode: _panelFocus,
          ringColor: look.panelRing(states: {LookState.focus}),
          ringWidth: look.panelRingWidth(),
          ringGap: look.panelRingGap(),
          child: KeyedSubtree(
            key: ValueKey(chosen),
            child: item.content ?? const SizedBox(height: 1),
          ),
        ),
      ),
    );
  }
}

/// A tab button with the proper semantics for Flutter's tab role enforcement.
/// Unlike [Pressable], this gives every tab a tap action even when disabled.
class _TabButton extends StatefulWidget {
  const _TabButton({
    required this.focusNode,
    required this.isDisabled,
    required this.isSelected,
    required this.label,
    required this.onTap,
    required this.child,
  });

  final FocusNode focusNode;
  final bool isDisabled;
  final bool isSelected;
  final String label;
  final VoidCallback onTap;
  final Widget child;

  @override
  State<_TabButton> createState() => _TabButtonState();
}

class _TabButtonState extends State<_TabButton> {
  @override
  Widget build(BuildContext context) {
    return PressArea(
      least: 48,
      child: Semantics(
        role: SemanticsRole.tab,
        container: true,
        selected: widget.isSelected,
        label: widget.label,
        enabled: !widget.isDisabled,
        onTap: widget.onTap,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          child: MouseRegion(
            child: Focus(
              focusNode: widget.focusNode,
              canRequestFocus: !widget.isDisabled,
              child: ExcludeSemantics(child: widget.child),
            ),
          ),
        ),
      ),
    );
  }
}

/// The list of tabs with the mark behind the chosen one.
class _TabList extends StatefulWidget {
  const _TabList({
    required this.look,
    required this.variant,
    required this.selectedIndex,
    required this.height,
    required this.tabKeys,
    required this.child,
  });

  final TabsLook look;
  final PmTabsVariant variant;
  final int? selectedIndex;
  final double height;
  final List<GlobalKey> tabKeys;
  final Widget child;

  @override
  State<_TabList> createState() => _TabListState();
}

class _TabListState extends State<_TabList> with TickerProviderStateMixin {
  late final _markX = MovingValue(this, 0, MovingKind.place);
  late final _markWidth = MovingValue(this, 0, MovingKind.place);
  late final _markOpacity = MovingValue(this, 0, MovingKind.look);

  var _hadMark = false;

  final _listKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measure();
    });
  }

  @override
  void didUpdateWidget(_TabList before) {
    super.didUpdateWidget(before);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measure();
    });
  }

  @override
  void dispose() {
    _markX.dispose();
    _markWidth.dispose();
    _markOpacity.dispose();
    super.dispose();
  }

  void _measure() {
    final selected = widget.selectedIndex;
    if (selected == null) {
      if (_hadMark) {
        _markOpacity.to(
          0,
          PmTimed(
            duration: PmMotion.base.durationD160,
            curve: PmMotion.base.curveStandard,
          ),
        );
      }
      return;
    }

    final tabKey = widget.tabKeys[selected];
    final tabBox = tabKey.currentContext?.findRenderObject() as RenderBox?;
    final listBox = _listKey.currentContext?.findRenderObject() as RenderBox?;
    if (tabBox == null ||
        listBox == null ||
        !tabBox.attached ||
        !listBox.attached)
      return;
    final offset = tabBox.localToGlobal(Offset.zero, ancestor: listBox);
    final x = offset.dx;
    final w = tabBox.size.width;

    if (!_hadMark) {
      _markX.jump(x);
      _markWidth.jump(w);
      _markOpacity.to(
        1,
        PmTimed(
          duration: PmMotion.base.durationD160,
          curve: PmMotion.base.curveStandard,
        ),
      );
      _hadMark = true;
    } else {
      _markX.to(x, TabsLook.markXMotion.transition!);
      _markWidth.to(w, TabsLook.markXMotion.transition!);
      if (_markOpacity.value < 1) {
        _markOpacity.to(
          1,
          PmTimed(
            duration: PmMotion.base.durationD160,
            curve: PmMotion.base.curveStandard,
          ),
        );
      }
      _hadMark = true;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    _markX.reduced = theme.reduced;
    _markWidth.reduced = theme.reduced;
    _markOpacity.reduced = theme.reduced;

    final look = widget.look;
    final variant = widget.variant;
    final height = widget.height;
    final isLine = variant == PmTabsVariant.line;
    final markHeight = look.markHeight(variant: variant) ?? height;

    return SizedBox(
      key: _listKey,
      height: height,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          widget.child,
          // The mark behind/under the selected tab.
          AnimatedBuilder(
            animation: Listenable.merge([_markX, _markWidth, _markOpacity]),
            builder: (context, _) {
              final opacity = clampDouble(_markOpacity.value, 0, 1);
              if (opacity == 0 || _markWidth.value <= 0) {
                return const SizedBox.shrink();
              }
              return Positioned(
                left: _markX.value,
                width: _markWidth.value,
                top: isLine ? null : 0,
                bottom: 0,
                height: isLine ? markHeight : null,
                child: IgnorePointer(
                  child: Opacity(
                    opacity: opacity,
                    child: Part(
                      'mark',
                      child: Surface(
                        radius: isLine ? 0 : look.pillRadius(),
                        fill: isLine
                            ? look.markFill(variant: variant)
                            : look.pillFill(variant: variant),
                        line: look.pillLine(variant: variant),
                        lineWidth: look.pillLineWidth(),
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

/// The content of one tab: icon and label.
class _TabContent extends StatefulWidget {
  const _TabContent({
    required this.item,
    required this.look,
    required this.variant,
    required this.isSelected,
    required this.paddingX,
    required this.gap,
  });

  final PmTabsItem item;
  final TabsLook look;
  final PmTabsVariant variant;
  final bool isSelected;
  final double paddingX;
  final double gap;

  @override
  State<_TabContent> createState() => _TabContentState();
}

class _TabContentState extends State<_TabContent>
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
    final color = look.tabColor(
      choices: choices,
      states: const {},
      variant: widget.variant,
    );
    _color.to(
      color,
      TabsLook.tabColorMotion.transition!,
      colors: PmTheme.of(context).colors,
    );
    final text = look.tabText();
    return AnimatedBuilder(
      animation: _color,
      builder: (context, _) => DefaultTextStyle(
        style: text.style.copyWith(color: _color.value),
        child: IconTheme.merge(
          data: IconThemeData(color: _color.value),
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: widget.paddingX),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (widget.item.icon != null)
                    Padding(
                      padding: EdgeInsetsDirectional.only(end: widget.gap),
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
                  Flexible(child: CutText(widget.item.label)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The panel of a tab. It takes the focus when nothing inside it can, and shows the focus line then.
class _Panel extends StatefulWidget {
  const _Panel({
    required this.focusNode,
    required this.ringColor,
    required this.ringWidth,
    required this.ringGap,
    required this.child,
  });

  final FocusNode focusNode;
  final Color? ringColor;
  final double ringWidth;
  final double ringGap;
  final Widget child;

  @override
  State<_Panel> createState() => _PanelState();
}

class _PanelState extends State<_Panel> {
  var _focused = false;

  @override
  Widget build(BuildContext context) {
    final showRing = _focused;
    return Semantics(
      role: SemanticsRole.tabPanel,
      explicitChildNodes: true,
      child: Focus(
        focusNode: widget.focusNode,
        onFocusChange: (focused) => setState(() => _focused = focused),
        child: CustomPaint(
          painter: showRing
              ? _RingPainter(
                  color: widget.ringColor!,
                  width: widget.ringWidth,
                  gap: widget.ringGap,
                )
              : null,
          child: widget.child,
        ),
      ),
    );
  }
}

/// Paints the focus ring around the panel.
class _RingPainter extends CustomPainter {
  _RingPainter({required this.color, required this.width, required this.gap});

  final Color color;
  final double width;
  final double gap;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(
      rect.inflate(gap + width / 2),
      Radius.circular(width),
    );
    canvas.drawRRect(
      rrect,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = width,
    );
  }

  @override
  bool shouldRepaint(_RingPainter before) =>
      color != before.color || width != before.width || gap != before.gap;
}
