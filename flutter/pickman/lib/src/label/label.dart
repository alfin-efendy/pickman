import 'package:flutter/widgets.dart';

import '../shared/label_name.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/text_style.dart';
import '../theme/press_reach.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// The visible name of a control, as in `PmLabel(text: 'Email', control: focusNode)`.
/// The control was given the same focus node. It takes the text as its name, and a press on the Label
/// gives it the focus. A Checkbox and a Switch also change.
class PmLabel extends StatefulWidget {
  const PmLabel({
    super.key,
    required this.text,
    this.control,
    this.disabled = LabelDefaults.disabled,
  });

  /// The text that is shown.
  final String text;

  /// The focus node of the control that it names.
  final FocusNode? control;

  final bool disabled;

  @override
  State<PmLabel> createState() => _PmLabelState();
}

class _PmLabelState extends State<PmLabel> {
  @override
  void initState() {
    super.initState();
    _name(widget.control);
  }

  @override
  void didUpdateWidget(PmLabel before) {
    super.didUpdateWidget(before);
    if (before.control != widget.control) _forget(before.control);
    _name(widget.control);
  }

  @override
  void dispose() {
    _forget(widget.control);
    super.dispose();
  }

  void _name(FocusNode? control) {
    if (control != null) LabelName.of(control).give(this, widget.text);
  }

  void _forget(FocusNode? control) {
    if (control != null) LabelName.of(control).takeBack(this);
  }

  void _press() {
    final control = widget.control;
    if (control == null) return;
    control.requestFocus();
    // What is pressed itself takes the press too. A Radio Group only gives the focus on to its item.
    if (control.context case final context?) {
      Actions.maybeInvoke(context, const PressFromLabel());
    }
  }

  @override
  Widget build(BuildContext context) {
    final PmLabel(:text, :control, :disabled) = widget;
    final theme = PmTheme.of(context);
    final look = LabelLook(theme.colors, theme.text, theme.iconScale);

    // Where a parent stretches it, a press beside the text does nothing.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: Part(
        'text',
        child: LeadsTo(
          control: control,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            excludeFromSemantics: true,
            onTap: disabled || control == null ? null : _press,
            child: Opacity(
              opacity: look.textOpacity(
                states: {if (disabled) LookState.disabled},
              ),
              child: Text(
                text,
                style: look.textText().style.copyWith(color: look.textColor()),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
