import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../shared/announce.dart';
import '../shared/field_scope.dart';
import '../shared/label_name.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'field_column.dart';
import 'look.g.dart';

/// Ties a label, a control, a help text and an error together, as in
/// ```dart
/// PmField(
///   label: 'Name',
///   description: 'Shown to the agent and in shared sessions.',
///   control: PmInput(value: name, onValueChange: setName),
/// )
/// ```
///
/// A screen reader on Android or iOS says the [error] with the control, but not that the control is required or
/// invalid, because Flutter hands neither on to these systems.
class PmField extends StatefulWidget {
  const PmField({
    super.key,
    required this.label,
    required this.control,
    this.description,
    this.error,
    this.required = FieldDefaults.required,
    this.disabled = FieldDefaults.disabled,
  });

  /// Becomes the name of the control. A Checkbox, a Switch and a Toggle keep their own label as their name.
  final String label;

  /// Any control of the kit.
  final Widget control;

  /// A help text below the control.
  final String? description;

  /// Takes the place of the [description] and makes the control invalid.
  final String? error;

  /// It is announced only.
  final bool required;

  /// Also for the control. All of the Field is dimmed once.
  final bool disabled;

  /// The [error], or null when it has no letter.
  String? get _error => _textOf(error);

  static String? _textOf(String? text) => text == '' ? null : text;

  @override
  State<PmField> createState() => _PmFieldState();
}

class _PmFieldState extends State<PmField> with TickerProviderStateMixin {
  static final _fade = FieldLook.errorOpacityMotion;
  static final _way = FieldLook.errorYMotion;

  /// How the error stands there. One that is there from the start is at its end.
  late final _opacity = MovingValue(this, _fade.to!, MovingKind.look);
  late final _y = MovingValue(this, _way.to!, MovingKind.place);

  /// Whether it begins to enter in this frame, with the motion setting of that.
  var _isEntering = false;

  final _says = FieldControl();

  /// Around the control. It never has the focus itself.
  final _around = FocusNode(
    debugLabel: 'PmField',
    canRequestFocus: false,
    skipTraversal: true,
  );

  late final _FocusOfControl _focus;

  /// What the error says to a screen reader. That is the one before, or null without one, for the frame in which it
  /// is not known yet who says a new one.
  String? _said;

  /// Whether [_said] is announced by itself, and not only with the control.
  var _isAnnounced = false;

  /// Whether that is to be decided in this frame, and whether the control has said the new error already.
  var _isDue = false;
  var _isSaid = false;

  @override
  void initState() {
    super.initState();
    _focus = _FocusOfControl(_says.controlOf);
    _said = widget._error;
  }

  @override
  void didUpdateWidget(PmField before) {
    super.didUpdateWidget(before);
    final error = widget._error;
    if (error == before._error) return;
    _isDue = _isEntering = false;
    if (error == null) {
      _said = null;
      _isAnnounced = false;
      return;
    }
    // Another text of an error that shows already moves nothing.
    if (before._error == null) _isEntering = true;
    // An application may give the new control the very same focus node. Then the focus manager tells of
    // no change, but the node is attached to another place after the build.
    final node = FocusManager.instance.primaryFocus;
    final place = node?.context;
    // Whether the control says it is known one frame later: an application may move the focus there only
    // after the frame that shows the error.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      setState(() {
        _isDue = true;
        // Also when the focus leaves it now.
        _isSaid =
            _focus.hasJustCome ||
            (node != null &&
                node.hasPrimaryFocus &&
                node.context != place &&
                _says.controlOf(node) != null);
      });
    });
  }

  @override
  void dispose() {
    _opacity.dispose();
    _y.dispose();
    _focus.dispose();
    _around.dispose();
    _says.dispose();
    super.dispose();
  }

  /// The control that a press on the label leads to now, with the focus node that gets the focus then.
  (Object, FocusNode)? get _labelled {
    if (widget.disabled) return null;
    // Not only what Tab reaches: an application may keep a control out of its order.
    final nodes = [
      for (final node in _around.descendants)
        if (node.canRequestFocus)
          if (_says.controlOf(node) case final control?) (control, node),
    ];
    if (nodes.isEmpty) return null;
    // From the inside to the outside. The outermost one of a group passes the focus on to the entry that Tab
    // would reach.
    return nodes.lastWhere((one) => one.$1 == nodes.first.$1);
  }

  /// What a press on the label belongs to: the control, and what tells it from another one in its place. Without
  /// a key, a Field with another label is another one, and so is a control that is announced by another name of
  /// its own.
  Object? get _target => switch (_labelled) {
    (final control, _) when widget.key != null => control,
    // What takes the label as its name has no other one. Any other control is known by its place in the tree.
    (final BuildContext control, _)
        when !FieldScope.hasKeyBelow<FieldScope>(control) =>
      (control, widget.label, NamedByLabel.around(control)),
    (final control, _) => (control, widget.label),
    null => null,
  };

  @override
  Widget build(BuildContext context) {
    final PmField(:label, :control, :required, :disabled, _error: error) =
        widget;
    final theme = PmTheme.of(context);
    final look = FieldLook(theme.colors, theme.text, theme.iconScale);
    final description = PmField._textOf(widget.description);
    _opacity.reduced = theme.reduced;
    _y.reduced = theme.reduced;
    if (_isEntering) {
      _isEntering = false;
      _opacity
        ..jump(_fade.from!)
        ..to(_fade.to!, _fade.transition!);
      _y
        ..jump(_way.from!)
        ..to(_way.to!, _way.transition!);
    }
    if (_isDue) {
      _isDue = false;
      // The same as before is no news.
      if (_said != error) _isAnnounced = !_isSaid && !_focus.hasJustCome;
      _said = error;
    }

    return Part(
      'root',
      child: Opacity(
        opacity: look.rootOpacity(states: {if (disabled) LookState.disabled}),
        child: FieldColumn(
          says: _says,
          gap: look.rootGap(),
          radioGroupGap: FieldLook.radioGroupGap,
          label: Part('label', child: _label(look, label, disabled: disabled)),
          control: Focus(
            focusNode: _around,
            includeSemantics: false,
            child: FieldScope(
              control: _says,
              label: label,
              description: description,
              error: error,
              required: required,
              disabled: disabled,
              hasKey: widget.key != null,
              child: control,
            ),
          ),
          help: switch ((error, description)) {
            (final error?, _) => Part('error', child: _errorText(look, error)),
            (null, final text?) => Part(
              'description',
              // The control says it.
              child: ExcludeSemantics(
                child: _HelpText(
                  text,
                  look.descriptionText(),
                  look.descriptionColor(),
                ),
              ),
            ),
            (null, null) => null,
          },
        ),
      ),
    );
  }

  Widget _label(FieldLook look, String label, {required bool disabled}) {
    final text = LeadingPress(
      target: () => _target,
      onPress: () => PressFromLabel.on(_labelled!.$2),
      child: _Words(label, look.labelText(), look.labelColor()),
    );
    // A press on it leaves the focus to a text field that has it already.
    // Keep the recogniser in place: disposing it would give a cancelled press to the parent.
    return TextFieldTapRegion(enabled: !disabled, child: text);
  }

  Widget _errorText(FieldLook look, String error) => Announced(
    role: _isAnnounced ? SemanticsRole.status : null,
    speaks: _isAnnounced,
    label: _said,
    child: AnimatedBuilder(
      animation: Listenable.merge([_opacity, _y]),
      builder: (context, text) => Opacity(
        opacity: _opacity.value,
        child: Transform.translate(offset: Offset(0, _y.value), child: text),
      ),
      child: _HelpText(error, look.errorText(), look.errorColor()),
    ),
  );
}

/// A text of the Field, in its own style alone.
class _Words extends StatelessWidget {
  const _Words(this.text, this.style, this.color, {this.features});

  final String text;
  final LookText style;
  final Color color;
  final List<FontFeature>? features;

  @override
  Widget build(BuildContext context) => ContentColor(
    color: color,
    style: style.style.copyWith(fontFeatures: features),
    child: Text(text),
  );
}

/// The description or the error. Its digits have equal width, because it may count while the user types.
class _HelpText extends _Words {
  const _HelpText(super.text, super.style, super.color)
    : super(features: const [FontFeature.tabularFigures()]);
}

/// Knows when the focus comes to the control of a Field.
class _FocusOfControl {
  _FocusOfControl(this._controlOf) {
    _manager.addListener(_look);
  }

  final _manager = FocusManager.instance;

  final Object? Function(FocusNode node) _controlOf;

  /// The control that has it. Another one may take its place in the same Field.
  Object? _control;

  /// Whether it is there and has come since the frame before the last one.
  bool get hasJustCome => _control != null && _frames > 0;

  /// For how many more frames that holds.
  var _frames = 0;

  void _look() {
    final node = _manager.primaryFocus;
    final control = node == null ? null : _controlOf(node);
    if (control != null && control != _control) _count(2);
    _control = control;
  }

  void _count(int frames) {
    _frames = frames;
    if (frames > 0) {
      SchedulerBinding.instance
        ..addPostFrameCallback((_) {
          if (_frames == frames) _count(frames - 1);
        })
        ..ensureVisualUpdate();
    }
  }

  void dispose() {
    _manager.removeListener(_look);
    _frames = 0;
  }
}
