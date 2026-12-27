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
    this.label,
    this.description,
    this.error,
    this.required = false,
    this.disabled = false,
    required super.child,
  });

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
      label != before.label ||
      description != before.description ||
      error != before.error ||
      required != before.required ||
      disabled != before.disabled;
}
