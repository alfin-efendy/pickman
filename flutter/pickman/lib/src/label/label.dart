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
  LabelName? _name;

  @override
  void initState() {
    super.initState();
    _give();
  }

  @override
  void didUpdateWidget(PmLabel before) {
    super.didUpdateWidget(before);
    if (before.control != widget.control) {
      _takeBack();
      _give();
    } else {
      _name?.give(this, widget.text);
    }
  }

  @override
  void dispose() {
    _takeBack();
    super.dispose();
  }

  void _give() => _name = switch (widget.control) {
    final control? =>
      LabelName.of(control)
        ..addListener(_changed)
        ..give(this, widget.text),
    null => null,
  };

  void _takeBack() => _name
    ?..removeListener(_changed)
    ..takeBack(this);

  void _changed() => setState(() {});

  void _press() {
    final control = widget.control;
    if (control == null) return;
    control.requestFocus();
    // A Checkbox and a Switch take the press too.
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
              child: ExcludeSemantics(
                // The control says it as its name.
                excluding: _name?.isSaidFor(this) ?? false,
                child: Text(
                  text,
                  style: look.textText().style.copyWith(
                    color: look.textColor(),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
