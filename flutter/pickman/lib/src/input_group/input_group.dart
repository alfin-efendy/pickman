import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../input/look.g.dart' show InputLook;
import '../shared/cut_text.dart';
import '../shared/editable_field.dart';
import '../shared/field_scope.dart';
import '../shared/icon_slot.dart';
import '../shared/input_group_scope.dart';
import '../shared/label_name.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/press_gate.dart';
import '../shared/surface.dart';
import '../shared/text_frame.dart';
import '../shared/text_style.dart';
import '../theme/theme.dart';
import 'group_row.dart';
import 'look.g.dart';

/// An Input with something in front of or behind the text, in one frame, as in
/// ```dart
/// PmInputGroup(
///   start: r'$',
///   end: 'per day',
///   input: PmInput(label: 'Daily limit', value: limit, onValueChange: setLimit),
/// )
/// ```
class PmInputGroup extends StatefulWidget {
  const PmInputGroup({
    super.key,
    required this.input,
    this.start,
    this.end,
    this.startIcon,
    this.endIcon,
    this.startButtons,
    this.endButtons,
  });

  /// A `PmInput`. It is drawn without its own frame.
  final Widget input;

  /// A text before the text of the Input. It is announced with the Input.
  final String? start;

  /// A text behind the text of the Input. It is announced with the Input.
  final String? end;

  final Widget? startIcon;
  final Widget? endIcon;

  /// Buttons of the size `sm` or `iconSm`, the first one outermost. They are disabled when the Input is.
  ///
  /// One whose text may change while a finger holds it needs a key. Without a key, another text is another
  /// Button, and the press does nothing.
  final List<Widget>? startButtons;

  /// Buttons of the size `sm` or `iconSm`, the last one outermost. They are disabled when the Input is. Give a
  /// key to one whose text may change, as in [startButtons].
  final List<Widget>? endButtons;

  @override
  State<PmInputGroup> createState() => _PmInputGroupState();
}

class _PmInputGroupState extends State<PmInputGroup> {
  final _input = GroupedInput();

  /// The order of Tab in the group.
  final _order = ReadingOrderTraversalPolicy();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = InputGroupLook(theme.colors, theme.text, theme.iconScale);
    final PmInputGroup(:startIcon, :endIcon) = widget;
    final start = _textOf(widget.start);
    final end = _textOf(widget.end);
    final startButtons = widget.startButtons ?? const [];
    final endButtons = widget.endButtons ?? const [];
    final hasStartButtons = startButtons.isNotEmpty;
    final hasEndButtons = endButtons.isNotEmpty;
    final texts = [?start, ?end];

    final frame = Part(
      'frame',
      child: TextFrame(
        input: _input,
        look: TextFrameLook(
          height: look.frameHeight(),
          // The row has it, so that a press in it is one beside the text.
          padding: EdgeInsets.zero,
          ownWidth: InputGroupLook.ownWidth,
          radius: look.frameRadius(),
          fill: look.frameFill(),
          line: look.frameLine,
          lineWidth: look.frameLineWidth,
          lineMotion: InputGroupLook.frameLineMotion,
          ring: look.frameRing,
          ringWidth: look.frameRingWidth(),
          ringGap: look.frameRingGap(),
          ringMotion: InputGroupLook.frameRingMotion,
          opacity: look.frameOpacity,
          xMotion: InputGroupLook.frameXMotion,
        ),
        child: Stack(
          // The row is as high as the frame.
          fit: StackFit.passthrough,
          children: [
            Positioned.fill(
              child: _Ground(input: _input, target: () => _target),
            ),
            GroupRow(
              start: (
                padding: look.framePaddingStart(
                  hasStartButtons: hasStartButtons,
                ),
                gap: look.startEntriesGap(hasStartButtons: hasStartButtons),
              ),
              end: (
                padding: look.framePaddingEnd(hasEndButtons: hasEndButtons),
                gap: look.endEntriesGap(hasEndButtons: hasEndButtons),
              ),
              gap: look.frameGap(),
              radius: look.frameRadius(),
              caretWidth: InputLook(
                theme.colors,
                theme.text,
                theme.iconScale,
              ).caretWidth(),
              input: InputGroupScope(
                input: _input,
                texts: texts.isEmpty ? null : texts.join(' '),
                // A press on the ground may end on it too.
                child: MetaData(metaData: _input, child: widget.input),
              ),
              before: [
                if (start != null)
                  _text(
                    'startText',
                    start,
                    look.startTextText(),
                    look.startTextColor(),
                  ),
                if (startIcon != null)
                  _icon(
                    'startIcon',
                    startIcon,
                    look.startIconSize(),
                    look.startIconColor(),
                  ),
                ..._buttons('start', startButtons).reversed,
              ],
              behind: [
                if (end != null)
                  _text(
                    'endText',
                    end,
                    look.endTextText(),
                    look.endTextColor(),
                  ),
                if (endIcon != null)
                  _icon(
                    'endIcon',
                    endIcon,
                    look.endIconSize(),
                    look.endIconColor(),
                  ),
                ..._buttons('end', endButtons),
              ],
            ),
          ],
        ),
      ),
    );
    // Flutter sorts by places, and what the row has moved out of the frame would mix with what stands beside it.
    final parent = Focus.maybeOf(
      context,
      scopeOk: true,
      createDependency: false,
    );
    return FocusTraversalGroup(
      policy: parent == null ? _order : _GroupOrder(_order, parent),
      child: frame,
    );
  }

  /// The Input that a press on the group leads to now. Without a key, one that is announced by another name is
  /// another one that has taken its place and its state. The key may be its own, or stand on something around it
  /// up to the group, or on the Field that names it.
  Object? get _target {
    final input = _input.target;
    if (input is! State<EditableField>) return input;
    final State(:context, widget: EditableField(:label, :focusNode)) = input;
    final field = context.getInheritedWidgetOfExactType<FieldScope>();
    final hasKey =
        widget.key != null ||
        (field?.hasKey ?? false) ||
        FieldScope.hasKeyBelow<InputGroupScope>(context);
    final name = NamedByLabel.textFor(focusNode) ?? field?.label ?? label;
    return (input, hasKey ? null : name);
  }

  /// A text without a letter is none.
  static String? _textOf(String? text) => text == '' ? null : text;

  static (GroupEntry, Widget) _text(
    String part,
    String text,
    LookText style,
    Color color,
  ) => (
    GroupEntry.text,
    _Drawn(part, color: color, style: style.style, child: CutText(text)),
  );

  static (GroupEntry, Widget) _icon(
    String part,
    Widget icon,
    double size,
    Color color,
  ) => (
    GroupEntry.icon,
    _Drawn(
      part,
      color: color,
      child: IconSlot(icon, size: size),
    ),
  );

  List<(GroupEntry, Widget)> _buttons(String side, List<Widget> buttons) {
    final isFieldDisabled = FieldScope.of(context).disabled;
    return [
      for (final (index, button) in buttons.indexed)
        (
          GroupEntry.button,
          _Dependent(
            // It keeps its focus when a text or an icon beside it comes or goes.
            key: ValueKey((side, button.key ?? index)),
            input: _input,
            isFieldDisabled: isFieldDisabled,
            isKnownByName: button.key == null,
            child: button,
          ),
        ),
    ];
  }
}

/// Tab follows the row. The arrows use the policy of the page so that it remembers where the focus came from
/// when it left the row. By the time the opposite arrow goes back, that Button may be out of sight again.
class _GroupOrder extends FocusTraversalPolicy {
  const _GroupOrder(this._reading, this._parent);

  final FocusTraversalPolicy _reading;
  final FocusNode _parent;

  FocusTraversalPolicy get _page =>
      FocusTraversalGroup.maybeOfNode(_parent) ?? _reading;

  @override
  TraversalRequestFocusCallback get requestFocusCallback =>
      _page.requestFocusCallback;

  @override
  Iterable<FocusNode> sortDescendants(
    Iterable<FocusNode> nodes,
    FocusNode current,
  ) => _reading.sortDescendants(nodes, current);

  @override
  bool inDirection(FocusNode current, TraversalDirection direction) {
    // Flutter follows the focused child of the scope, but keeps the history at the group of the caller.
    // Ask from the page, unless a scope of its own stands inside the row, such as a panel.
    final from = current.nearestScope == _parent.nearestScope
        ? _parent
        : current;
    return _page.inDirection(from, direction);
  }

  @override
  FocusNode? findFirstFocusInDirection(
    FocusNode current,
    TraversalDirection direction,
  ) => _page.findFirstFocusInDirection(current, direction);

  @override
  void invalidateScopeData(FocusScopeNode node) {
    super.invalidateScopeData(node);
    _page.invalidateScopeData(node);
  }
}

/// A text or an icon of the group. A press goes through it to the [_Ground], the Input announces the text, and
/// where the application lets its page be selected, this is left out.
class _Drawn extends StatelessWidget {
  _Drawn(
    this.part, {
    required this.color,
    this.style = const TextStyle(),
    required this.child,
  }) : super(key: ValueKey(part));

  final String part;
  final Color color;
  final TextStyle style;
  final Widget child;

  @override
  Widget build(BuildContext context) => Part(
    part,
    child: IgnorePointer(
      child: ExcludeSemantics(
        child: SelectionContainer.disabled(
          child: ContentColor(color: color, style: style, child: child),
        ),
      ),
    ),
  );
}

/// What lies below everything in the frame: a press that nothing else takes puts the caret into the Input.
class _Ground extends StatelessWidget {
  const _Ground({required this.input, required this.target});

  final GroupedInput input;
  final Object? Function() target;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: input,
    builder: (context, _) => MouseRegion(
      cursor: input.isDisabled ? MouseCursor.defer : SystemMouseCursors.text,
      child: LeadingPress(
        target: target,
        onPress: input.takeCaret,
        piece: input,
      ),
    ),
  );
}

/// A Button of the group. It is disabled while the Input is, and the frame dims it. What a Field says is
/// meant for the Input and does not reach it.
class _Dependent extends StatelessWidget {
  const _Dependent({
    super.key,
    required this.input,
    required this.isFieldDisabled,
    required this.isKnownByName,
    required this.child,
  });

  final GroupedInput input;

  /// The Input may hear of it only after the Buttons are built.
  final bool isFieldDisabled;

  /// Where the application gives no key, the next Button of a list takes the place of one that goes.
  final bool isKnownByName;

  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: input,
    builder: (context, _) {
      final isDisabled = isFieldDisabled || input.isDisabled;
      return _Gate(
        input: input,
        isKnown: isDisabled,
        child: PressGate(
          isShut: input.isShut,
          allowsPress: GroupRow.allowsPress,
          isKnownByName: isKnownByName,
          child: FieldScope(disabled: isDisabled, child: child),
        ),
      );
    },
  );
}

/// Keeps every new press from a Button in the one frame in which its Input is disabled and the Button does not
/// know it yet: when the Input changes without the group, or is built after it. A press that is on its way,
/// the keys and the focus are stopped by the [PressGate].
class _Gate extends SingleChildRenderObjectWidget {
  const _Gate({
    required this.input,
    required this.isKnown,
    required super.child,
  });

  final GroupedInput input;

  /// Whether the Button knows that it is disabled.
  final bool isKnown;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderGate(input, isKnown: isKnown);

  @override
  void updateRenderObject(
    BuildContext context,
    covariant _RenderGate renderObject,
  ) => renderObject.isKnown = isKnown;
}

class _RenderGate extends RenderAbsorbPointer {
  _RenderGate(this._input, {required this._isKnown}) : super(absorbing: false);

  final GroupedInput _input;

  bool _isKnown;
  set isKnown(bool value) {
    _isKnown = value;
    _shut();
  }

  void _shut() => absorbing = _input.isDisabled && !_isKnown;

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _input.states.addListener(_shut);
    _shut();
  }

  @override
  void detach() {
    _input.states.removeListener(_shut);
    super.detach();
  }
}
