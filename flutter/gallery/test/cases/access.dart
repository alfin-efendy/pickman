// What a screen reader gets, in the words of the contracts. The two tables stand in section 8 of
// docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md.

import 'dart:ui';

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/use.dart';

import 'contract.dart';
import 'scene.dart';

/// What a screen reader gets of one node.
class Access {
  Access(this.node) : _data = node.getSemanticsData();

  final SemanticsNode node;
  final SemanticsData _data;

  SemanticsFlags get _flags => _data.flagsCollection;

  /// Every role that the node can stand for. Flutter says the same of a button that opens something
  /// and of a combobox, and tells a group and a tooltip only by what else the node has.
  late final List<String> roles = () {
    final checkable = _flags.isChecked != CheckedState.none;
    final role = switch (_data.role) {
      SemanticsRole.tabBar => 'tablist',
      SemanticsRole.tab => 'tab',
      SemanticsRole.tabPanel => 'tabpanel',
      SemanticsRole.radioGroup => 'radiogroup',
      SemanticsRole.list => 'listbox',
      SemanticsRole.listItem when _flags.isSelected != Tristate.none =>
        'option',
      SemanticsRole.dialog => 'dialog',
      SemanticsRole.alertDialog => 'alertdialog',
      SemanticsRole.menu => 'menu',
      SemanticsRole.menuItem => 'menuitem',
      SemanticsRole.menuItemCheckbox => 'menuitemcheckbox',
      SemanticsRole.menuItemRadio => 'menuitemradio',
      SemanticsRole.status => 'status',
      SemanticsRole.alert => 'alert',
      SemanticsRole.none when _flags.isTextField => 'textbox',
      SemanticsRole.none when _flags.isLink => 'link',
      SemanticsRole.none when _flags.isToggled != Tristate.none => 'switch',
      SemanticsRole.none when checkable && _flags.isInMutuallyExclusiveGroup =>
        'radio',
      SemanticsRole.none when checkable => 'checkbox',
      SemanticsRole.none when _flags.isButton => 'button',
      SemanticsRole.none when _flags.isHeader && _data.headingLevel > 0 =>
        'heading',
      _ => null,
    };
    final holdsOthers =
        node.childrenCount > 0 && !node.mergeAllDescendantsIntoThisNode;
    return [
      ?role,
      if (role == 'button' && _flags.isExpanded != Tristate.none) 'combobox',
      if (role == null && _data.label.isNotEmpty && holdsOthers) 'group',
      if (_data.tooltip.isNotEmpty) 'tooltip',
    ];
  }();

  /// What Flutter calls it where the table has no word for it, such as `progressBar`.
  late final String? otherRole = switch (_data.role) {
    _ when roles.isNotEmpty => null,
    SemanticsRole.none when _flags.isImage => 'image',
    SemanticsRole.none when _flags.isSlider => 'slider',
    SemanticsRole.none when _flags.isKeyboardKey => 'keyboardKey',
    SemanticsRole.none when _flags.isHeader => 'header',
    SemanticsRole.none => null,
    final role => role.name,
  };

  /// Whether it is announced with a role, one of the table or another.
  bool get hasRole => roles.isNotEmpty || otherRole != null;

  /// Whether it says anything at all.
  bool get speaks =>
      hasRole || _data.label.isNotEmpty || _data.value.isNotEmpty;

  /// Whether it is announced when it changes: a live region, or a role that is one by itself.
  bool get isLive =>
      _flags.isLiveRegion ||
      _data.role == SemanticsRole.status ||
      _data.role == SemanticsRole.alert;

  /// What is announced of it by itself. That it is busy is a state and no text.
  String get text => [
    for (final text in [_data.label, if (!_isBusy) _data.value])
      if (text.isNotEmpty) text.replaceAll('\n', ' '),
  ].join(' ');

  /// A key of `access` in a case, or null when a screen reader gets nothing of it. [role] is the one
  /// that the case expects.
  Object? read(String key, {String? role}) => switch (key) {
    'role' => roles.contains(role) ? role : roles.firstOrNull ?? otherRole,
    'name' => _text(role == 'tooltip' ? _data.tooltip : _data.label),
    // The text of a Tooltip is the last part of a description, and stands in a property of its own.
    'description' => _text(
      [_data.hint, _data.tooltip].where((text) => text.isNotEmpty).join(' '),
    ),
    'value' => _isBusy ? null : _text(_data.value),
    'level' => _data.headingLevel > 0 ? _data.headingLevel : null,
    'checked' => switch (_flags.isChecked) {
      CheckedState.none => _yes(_flags.isToggled),
      final checked => checked == CheckedState.isTrue,
    },
    'mixed' =>
      _flags.isChecked == CheckedState.none
          ? null
          : _flags.isChecked == CheckedState.mixed,
    'pressed' => _flags.isButton ? _yes(_flags.isSelected) : null,
    'selected' => _flags.isButton ? null : _yes(_flags.isSelected),
    'expanded' => _yes(_flags.isExpanded),
    // These four are said only while they hold.
    'disabled' => _flags.isEnabled == Tristate.isFalse,
    'busy' => _isBusy,
    'invalid' => _data.validationResult == SemanticsValidationResult.invalid,
    'required' => _flags.isRequired == Tristate.isTrue,
    _ => throw ArgumentError.value(key, 'access', 'is no key of a case'),
  };

  /// Flutter has no state for busy, so the kit says its word for it as the value. In a text field
  /// the value is what the user wrote.
  bool get _isBusy =>
      !_flags.isTextField && _data.value == PmWords.english.loading;

  static String? _text(String text) => text.isEmpty ? null : text;

  static bool? _yes(Tristate state) => switch (state) {
    Tristate.none => null,
    Tristate.isTrue => true,
    Tristate.isFalse => false,
  };
}

/// Every node of the component under test, from the outside to the inside. What stands in a [Use]
/// belongs to another component.
List<Access> nodesOfComponent() =>
    _nodesIn(WidgetsBinding.instance.rootElement!);

/// Those of the component itself: a part with a role of its own in the contract does not stand for it.
List<Access> nodesOfItself(CaseContract contract) =>
    _nodesIn(WidgetsBinding.instance.rootElement!, except: contract.hasRole);

List<Access> _nodesIn(
  Element root, {
  bool outermost = false,
  bool Function(String part)? except,
}) {
  final nodes = <Access>[];
  void visit(Element element) {
    if (element.widget is Use && element != root) return;
    if (element.widget case Part(:final name)
        when except?.call(name) ?? false) {
      return;
    }
    if (element is RenderObjectElement) {
      if (_nodeOf(element.renderObject) case final node?) {
        nodes.add(Access(node));
        if (outermost) return;
      }
    }
    element.debugVisitOnstageChildren(visit);
  }

  visit(root);
  return nodes;
}

SemanticsNode? _nodeOf(RenderObject object) => switch (object.debugSemantics) {
  final node? when node.attached && !node.isMergedIntoParent => node,
  _ => null,
};

/// The node that stands for the component: the first with one of these roles, else the first with
/// any role, else the first that says something.
Access? accessOfComponent(CaseContract contract, Set<String> roles) {
  final nodes = nodesOfItself(contract);
  return nodes.where((node) => node.roles.any(roles.contains)).firstOrNull ??
      nodes.where((node) => node.hasRole).firstOrNull ??
      nodes.where((node) => node.speaks).firstOrNull;
}

/// The node of a part: the one inside it, or the one around it when the part has none of its own,
/// or when several stand in it.
Access? accessOfPart(Placed placed) {
  final inside = _nodesIn(placed.element, outermost: true);
  if (inside.length == 1) return inside.single;
  for (
    var object = placed.element.renderObject?.parent;
    object != null;
    object = object.parent
  ) {
    if (_nodeOf(object) case final node?) return Access(node);
  }
  return null;
}

/// Whether nothing in the part has a node of its own, as in one that is hidden from screen readers.
bool isSilent(Placed placed) =>
    _nodesIn(placed.element).every((node) => !node.speaks);
