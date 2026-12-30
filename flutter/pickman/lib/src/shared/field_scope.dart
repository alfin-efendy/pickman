import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

/// What a Field sets for the control in it. A control reads it with [FieldScope.of], and announces
/// [hint], [required] and [validation] with its name. Checkbox, Switch and Toggle keep their own label as
/// their name, the others take [label]. A Button keeps its own too, because its name has to hold the
/// text that it shows.
///
/// Whoever holds a second control beside the one of the Field, such as the Buttons of an Input Group,
/// puts a scope of its own around that one, so that it does not take what is meant for the first.
class FieldScope extends InheritedWidget {
  const FieldScope({
    super.key,
    this.control,
    this.label,
    this.description,
    this.error,
    this.required = false,
    this.disabled = false,
    required super.child,
  });

  /// What the control tells the Field. Null in a scope that belongs to no Field.
  final FieldControl? control;

  final String? label;
  final String? description;

  /// It takes the place of the description and makes the control invalid.
  final String? error;

  final bool required;

  /// The control is disabled then, but does not dim itself: the Field dims all that stands in it.
  final bool disabled;

  /// What is announced behind the name of the control.
  String? get hint => error ?? description;

  /// Whether the control is announced as invalid.
  SemanticsValidationResult get validation => error == null
      ? SemanticsValidationResult.none
      : SemanticsValidationResult.invalid;

  /// The scope around [context], or an empty one without a Field.
  static FieldScope of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<FieldScope>() ?? _none;

  static const _none = FieldScope(child: SizedBox.shrink());

  @override
  bool updateShouldNotify(FieldScope before) =>
      control != before.control ||
      label != before.label ||
      description != before.description ||
      error != before.error ||
      required != before.required ||
      disabled != before.disabled;
}

/// What the control in a Field tells the Field about itself, through [TakesFieldLabel]. The control is
/// anywhere below the Field, also in a widget of the application. It tells while it is built, or laid out, so
/// a listener may only mark what is laid out or read afterwards.
class FieldControl extends ChangeNotifier {
  /// Each control that takes the label, and whether it is a Radio Group.
  final _takers = <Object, bool>{};

  /// Whether the label is the name of the control. Else the control has a name of its own.
  bool get takesLabel => _takers.isNotEmpty;

  /// Whether it is a Radio Group, which stands further from the texts.
  bool get isRadioGroup => _takers.containsValue(true);

  /// The control in the Field that a focus node belongs to, or null when it belongs to something beside or
  /// above it, such as a Button of an Input Group: that one has a scope of its own. It is the same for all
  /// nodes of one control, and another one when another control takes its place.
  Object? controlOf(FocusNode node) {
    final context = node.context;
    final scope = context?.getInheritedWidgetOfExactType<FieldScope>();
    if (scope?.control != this) return null;
    final taker = context!.findAncestorStateOfType<_TakesFieldLabelState>();
    return taker != null && _takers.containsKey(taker) ? taker : context;
  }

  void _tell(Object taker, {required bool isRadioGroup}) {
    if (_takers[taker] == isRadioGroup) return;
    _takers[taker] = isRadioGroup;
    notifyListeners();
  }

  void _leave(Object taker) {
    if (_takers.remove(taker) != null) notifyListeners();
  }
}

/// Stands around a control that has [FieldScope.label] as its name, and tells the Field so. The Field then
/// says its label no second time.
class TakesFieldLabel extends StatefulWidget {
  const TakesFieldLabel({
    super.key,
    this.isRadioGroup = false,
    required this.child,
  });

  final bool isRadioGroup;
  final Widget child;

  @override
  State<TakesFieldLabel> createState() => _TakesFieldLabelState();
}

class _TakesFieldLabelState extends State<TakesFieldLabel> {
  FieldControl? _control;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final control = FieldScope.of(context).control;
    if (control != _control) _control?._leave(this);
    _control = control;
    control?._tell(this, isRadioGroup: widget.isRadioGroup);
  }

  /// At once and not in [dispose], which comes after the frame is laid out. Where this only moves to another
  /// place, [didChangeDependencies] follows.
  @override
  void deactivate() {
    _control?._leave(this);
    _control = null;
    super.deactivate();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
