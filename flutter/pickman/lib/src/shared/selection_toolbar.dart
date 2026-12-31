/// The toolbar of a text field: "Cut", "Copy", "Paste" and "Select all", in one row.
library;

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../behavior/words.dart';
import '../theme/theme.dart';
import '../tokens/value.dart';
import 'look.dart';
import 'part.dart';
import 'press.dart';
import 'surface.dart';
import 'text_style.dart';
import 'trigger_scope.dart';

/// What a [SelectionToolbar] is drawn with. Its caller takes all of it from its look file.
class SelectionToolbarLook {
  const SelectionToolbarLook({
    required this.padding,
    required this.minWidth,
    required this.maxWidth,
    required this.radius,
    required this.fill,
    required this.line,
    required this.lineWidth,
    required this.shadow,
    required this.itemHeight,
    required this.itemPaddingX,
    required this.itemRadius,
    required this.itemFill,
    required this.itemFillMotion,
    required this.itemText,
    required this.itemColor,
    required this.pressArea,
  });

  final EdgeInsets padding;
  final double minWidth;
  final double maxWidth;
  final double radius;
  final Color fill;
  final Color line;
  final double lineWidth;
  final PmBoxShadow shadow;

  final double itemHeight;
  final double itemPaddingX;
  final double itemRadius;
  final Color? Function({required Set<LookState> states}) itemFill;
  final LookMotion itemFillMotion;
  final LookText itemText;
  final Color itemColor;

  /// The least press area of a button, in both directions.
  final double pressArea;
}

/// What a button of the toolbar does with the text, in the order of the buttons.
enum SelectionDeed {
  cut('cut'),
  copy('copy'),
  paste('paste'),
  selectAll('select-all');

  const SelectionDeed(this.part);

  /// The name of its button among the parts.
  final String part;

  String wordIn(PmWords words) => switch (this) {
    cut => words.cut,
    copy => words.copy,
    paste => words.paste,
    selectAll => words.selectAll,
  };
}

/// Shows a button for each of [deeds]. When they need more room than there is, the row scrolls sideways. It
/// belongs to its field, so no press on it takes the focus.
class SelectionToolbar extends StatelessWidget {
  const SelectionToolbar({
    super.key,
    required this.look,
    required this.deeds,
    required this.turn,
    required this.onPress,
  });

  final SelectionToolbarLook look;
  final List<SelectionDeed> deeds;

  /// The selection that they are for. With another one all of them are other buttons, so a finger that holds one
  /// does nothing any more.
  final Object turn;

  /// Is told of a press, and of the turn that it began in.
  final void Function(SelectionDeed deed, Object turn) onPress;

  @override
  Widget build(BuildContext context) => NotificationListener<Notification>(
    // It stands below the field in the tree, and what stands around that has no use for how far the row scrolls.
    onNotification: (_) => true,
    // Where the field is the trigger of a panel, these buttons do not open it.
    child: TriggerScope.none(
      child: ExcludeFocus(
        child: Part(
          'toolbar',
          child: MetaData(
            // Its edge lets no press through to what lies below.
            behavior: HitTestBehavior.opaque,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minWidth: look.minWidth,
                maxWidth: look.maxWidth,
              ),
              child: Surface(
                radius: look.radius,
                shadow: look.shadow,
                fill: look.fill,
                line: look.line,
                lineWidth: look.lineWidth,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(look.radius),
                  child: ScrollConfiguration(
                    behavior: ScrollConfiguration.of(context)
                        .copyWith(scrollbars: false, overscroll: false),
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      primary: false,
                      padding: look.padding,
                      child: _FilledRow(
                        least: look.minWidth - look.padding.horizontal,
                        direction: Directionality.of(context),
                        children: [
                          for (final deed in deeds) _button(context, deed),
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
    ),
  );

  Widget _button(BuildContext context, SelectionDeed deed) {
    final word = deed.wordIn(PmTheme.of(context).words);
    return Part(
      'toolbarItem/${deed.part}',
      key: ValueKey((deed, turn)),
      child: Pressable(
        least: look.pressArea,
        semantics: SemanticsProperties(button: true, label: word),
        onPress: () => onPress(deed, turn),
        builder: (context, states) => Surface(
          radius: look.itemRadius,
          fill: look.itemFill(
            states: {
              if (states.contains(LookState.hover) ||
                  states.contains(LookState.pressed))
                LookState.active,
            },
          ),
          fillMotion: look.itemFillMotion.transition,
          child: Container(
            // The next button begins where this one ends, so it is as wide as its press area.
            constraints: BoxConstraints(
              minWidth: look.pressArea,
              minHeight: look.itemHeight,
            ),
            padding: EdgeInsets.symmetric(horizontal: look.itemPaddingX),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Text(
                word,
                style: look.itemText.style.copyWith(color: look.itemColor),
                maxLines: 1,
                softWrap: false,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Its children side by side, each as wide as it needs. Where that is less than [least] together, all of them
/// share the rest.
class _FilledRow extends MultiChildRenderObjectWidget {
  const _FilledRow({
    required this.least,
    required this.direction,
    required super.children,
  });

  final double least;
  final TextDirection direction;

  @override
  _RenderFilledRow createRenderObject(BuildContext context) =>
      _RenderFilledRow(least, direction);

  @override
  void updateRenderObject(
    BuildContext context,
    _RenderFilledRow renderObject,
  ) => renderObject.set(least, direction);
}

class _Cell extends ContainerBoxParentData<RenderBox> {}

class _RenderFilledRow extends RenderBox
    with
        ContainerRenderObjectMixin<RenderBox, _Cell>,
        RenderBoxContainerDefaultsMixin<RenderBox, _Cell> {
  _RenderFilledRow(this._least, this._direction);

  double _least;
  TextDirection _direction;

  void set(double least, TextDirection direction) {
    if (least == _least && direction == _direction) return;
    _least = least;
    _direction = direction;
    markNeedsLayout();
  }

  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _Cell) child.parentData = _Cell();
  }

  /// How large the row is, and what each child gets beside its own width.
  ({Size size, double share}) _measure(ChildLayouter layoutChild) {
    var width = 0.0;
    var height = 0.0;
    for (final child in getChildrenAsList()) {
      final size = layoutChild(child, const BoxConstraints());
      width += size.width;
      height = math.max(height, size.height);
    }
    return (
      size: Size(math.max(width, _least), height),
      share: math.max(0, _least - width) / math.max(1, childCount),
    );
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) =>
      constraints.constrain(_measure(ChildLayoutHelper.dryLayoutChild).size);

  @override
  void performLayout() {
    final (size: needs, :share) = _measure(ChildLayoutHelper.layoutChild);
    size = constraints.constrain(needs);
    var at = 0.0;
    for (final child in getChildrenAsList()) {
      final width = child.size.width + share;
      child.layout(
        BoxConstraints.tight(Size(width, needs.height)),
        parentUsesSize: true,
      );
      final left = switch (_direction) {
        TextDirection.ltr => at,
        TextDirection.rtl => needs.width - at - width,
      };
      (child.parentData! as _Cell).offset = Offset(left, 0);
      at += width;
    }
  }

  @override
  void paint(PaintingContext context, Offset offset) =>
      defaultPaint(context, offset);

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      defaultHitTestChildren(result, position: position);
}
