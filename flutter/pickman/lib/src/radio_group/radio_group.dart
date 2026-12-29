import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../behavior/group.dart';
import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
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

  /// The focus of the group. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  State<PmRadioGroup> createState() => _PmRadioGroupState();
}

class _PmRadioGroupState extends State<PmRadioGroup>
    with TickerProviderStateMixin {
  /// The position of the dot, animating between items.
  late final _dotX = MovingValue(this, 0, MovingKind.place);
  late final _dotY = MovingValue(this, 0, MovingKind.place);

  /// The scale of the dot when it first appears.
  late final _dotScale = MovingValue(this, _hasDot ? 1 : 0, MovingKind.place);

  /// Whether the dot has ever been shown.
  var _hadDot = false;

  /// Focus nodes for each item.
  List<FocusNode> _itemFocuses = [];

  /// Keys for measuring item positions (for dot animation).
  List<GlobalKey> _itemKeys = [];

  /// The index of the item that last had the focus.
  int? _lastFocused;

  bool get _hasDot => _selectedIndex != null;

  int? get _selectedIndex {
    if (widget.value == null) return null;
    for (var i = 0; i < widget.items.length; i++) {
      if (widget.items[i].value == widget.value) return i;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _syncFocuses();
  }

  @override
  void didUpdateWidget(PmRadioGroup before) {
    super.didUpdateWidget(before);
    if (before.items.length != widget.items.length) _syncFocuses();
    // After a value change, measure to update dot position.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measureDot();
    });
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
    _dotX.dispose();
    _dotY.dispose();
    _dotScale.dispose();
    for (final focus in _itemFocuses) {
      focus
        ..removeListener(_onFocusChanged)
        ..dispose();
    }
    super.dispose();
  }

  bool _isItemDisabled(int index) =>
      widget.disabled || widget.items[index].disabled;

  void _choose(int index) {
    final item = widget.items[index];
    if (widget.value == item.value) return;
    widget.onValueChange?.call(item.value);
  }

  void _onItemKey(int index, LogicalKeyboardKey key) {
    final next = nextInGroup(
      widget.items.length,
      index,
      key,
      _isItemDisabled,
      const GroupOptions(direction: GroupDirection.column, loop: true),
    );
    if (next == null) return;
    _itemFocuses[next].requestFocus();
    _lastFocused = next;
    _choose(next);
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
    final selected = _selectedIndex;
    if (selected != null && !_isItemDisabled(selected)) return selected;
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

  void _measureDot() {
    final selected = _selectedIndex;
    if (selected == null) return;

    final itemKey = _itemKeys[selected];
    final itemBox = itemKey.currentContext?.findRenderObject() as RenderBox?;
    if (itemBox == null || !itemBox.attached) return;

    // We need to get the ring position relative to the list.
    // The ring is the first 20x20 in each item.
    final listContext = context;
    final listBox = listContext.findRenderObject() as RenderBox?;
    if (listBox == null || !listBox.attached) return;

    final offset = itemBox.localToGlobal(Offset.zero, ancestor: listBox);
    final ringCenter = Offset(
      offset.dx + 10, // ring is 20 wide, center at 10
      offset.dy + itemBox.size.height / 2,
    );

    if (!_hadDot) {
      _dotX.jump(ringCenter.dx);
      _dotY.jump(ringCenter.dy);
      _dotScale
        ..jump(RadioGroupLook.dotScaleMotion.from!)
        ..to(
          RadioGroupLook.dotScaleMotion.to!,
          RadioGroupLook.dotScaleMotion.transition!,
        );
      _hadDot = true;
    } else {
      _dotX.to(ringCenter.dx, RadioGroupLook.dotXMotion.transition!);
      _dotY.to(ringCenter.dy, RadioGroupLook.dotYMotion.transition!);
      if (_dotScale.value < 1) {
        _dotScale.to(1, RadioGroupLook.dotScaleMotion.transition!);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = RadioGroupLook(theme.colors, theme.text, theme.iconScale);
    final groupLabel = widget.label ?? field.label;
    final allDisabled = widget.disabled || field.disabled;
    final isInvalid = widget.invalid || field.error != null;

    _dotX.reduced = theme.reduced;
    _dotY.reduced = theme.reduced;
    _dotScale.reduced = theme.reduced;

    final tabTarget = _tabTarget(allDisabled);

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _measureDot();
    });

    return Semantics.fromProperties(
      container: true,
      explicitChildNodes: true,
      properties: SemanticsProperties(
        role: SemanticsRole.radioGroup,
        label: groupLabel,
        enabled: !allDisabled,
      ),
      child: Part(
        'list',
        child: Opacity(
          opacity: look.listOpacity(
            states: {
              if (widget.disabled && !field.disabled) LookState.disabled,
            },
          ),
          child: _RadioGroupLayout(
            look: look,
            dotX: _dotX,
            dotY: _dotY,
            dotScale: _dotScale,
            hasDot: _hasDot,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < widget.items.length; i++) ...[
                  if (i > 0) SizedBox(height: look.listGap()),
                  _buildItem(
                    context,
                    i,
                    look,
                    allDisabled,
                    tabTarget,
                    isInvalid,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildItem(
    BuildContext context,
    int index,
    RadioGroupLook look,
    bool allDisabled,
    int? tabTarget,
    bool isInvalid,
  ) {
    final item = widget.items[index];
    final isDisabled = allDisabled || item.disabled;
    final isSelected = _selectedIndex == index;
    final partName = 'ring/${_slug(item.value)}';

    _itemFocuses[index].skipTraversal = isDisabled || index != tabTarget;

    final labelStyle = look.labelText();

    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: RadioGroupLook.itemMinHeight),
      child: KeyedSubtree(
        key: _itemKeys[index],
        child: Focus(
          skipTraversal: true,
          canRequestFocus: false,
          onKeyEvent: (node, event) {
            if (event is! KeyDownEvent) return KeyEventResult.ignored;
            final key = event.logicalKey;
            if (key == LogicalKeyboardKey.arrowUp ||
                key == LogicalKeyboardKey.arrowDown ||
                key == LogicalKeyboardKey.arrowLeft ||
                key == LogicalKeyboardKey.arrowRight ||
                key == LogicalKeyboardKey.home ||
                key == LogicalKeyboardKey.end) {
              _onItemKey(index, key);
              return KeyEventResult.handled;
            }
            return KeyEventResult.ignored;
          },
          child: Part(
            partName,
            child: Pressable(
              least: look.pressArea(),
              disabled: isDisabled,
              focusNode: _itemFocuses[index],
              keys: const [LogicalKeyboardKey.space],
              onPress: isDisabled
                  ? null
                  : () {
                      if (!isSelected) {
                        _choose(index);
                      }
                    },
              semantics: SemanticsProperties(
                checked: isSelected,
                inMutuallyExclusiveGroup: true,
                label: item.label,
              ),
              builder: (context, states) {
                final ringWidget = PressScale(
                  scale: look.ringScale(states: states),
                  motion: RadioGroupLook.ringScaleMotion,
                  child: Surface(
                    radius: look.ringRadius(),
                    line: look.ringLine(
                      states: {if (isInvalid) LookState.error},
                      choices: {if (isSelected) LookChoice.selected},
                    ),
                    lineWidth: look.ringLineWidth(),
                    ring: look.ringRing(states: states),
                    ringWidth: look.ringRingWidth(),
                    ringGap: look.ringRingGap(),
                    child: SizedBox(
                      width: look.ringWidth(),
                      height: look.ringHeight(),
                    ),
                  ),
                );

                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Padding(
                      padding: EdgeInsets.only(
                        top: (labelStyle.line - look.ringHeight()) / 2,
                      ),
                      child: ringWidget,
                    ),
                    SizedBox(width: look.labelGap()),
                    Flexible(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Part(
                            'label',
                            child: Text(
                              item.label,
                              style: labelStyle.style.copyWith(
                                color: look.labelColor(),
                              ),
                            ),
                          ),
                          if (item.description != null) ...[
                            SizedBox(height: look.descriptionGap()),
                            Part(
                              'description',
                              child: Text(
                                item.description!,
                                style: look.descriptionText().style.copyWith(
                                  color: look.descriptionColor(),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// Draws the dot that glides between items.
class _RadioGroupLayout extends StatelessWidget {
  const _RadioGroupLayout({
    required this.look,
    required this.dotX,
    required this.dotY,
    required this.dotScale,
    required this.hasDot,
    required this.child,
  });

  final RadioGroupLook look;
  final MovingValue dotX;
  final MovingValue dotY;
  final MovingValue dotScale;
  final bool hasDot;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (!hasDot) return child;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        child,
        AnimatedBuilder(
          animation: Listenable.merge([dotX, dotY, dotScale]),
          builder: (context, _) {
            final scale = dotScale.value.clamp(0.0, 1.0);
            if (scale <= 0) return const SizedBox.shrink();
            final dotSize = look.dotSize();
            return Positioned(
              left: dotX.value - dotSize / 2,
              top: dotY.value - dotSize / 2,
              child: IgnorePointer(
                child: Transform.scale(
                  scale: scale,
                  child: Part(
                    'dot',
                    child: Container(
                      width: dotSize,
                      height: dotSize,
                      decoration: BoxDecoration(
                        color: look.dotFill(),
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}
