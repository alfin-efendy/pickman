import 'package:flutter/rendering.dart';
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

/// The control can silence this text when it takes the name, even when
/// it is built later than the Label in the same frame.
class _LabelText extends SingleChildRenderObjectWidget {
  const _LabelText({
    required this.name,
    required this.text,
    required super.child,
  });

  final LabelName? name;
  final String text;

  @override
  _RenderLabelText createRenderObject(BuildContext context) =>
      _RenderLabelText(this);

  @override
  void updateRenderObject(
    BuildContext context,
    _RenderLabelText renderObject,
  ) => renderObject.update(this);
}

class _RenderLabelText extends RenderExcludeSemantics {
  _RenderLabelText(this._label) : super(excluding: false);

  _LabelText _label;

  void update(_LabelText label) {
    if (attached && _label.name != label.name) _label.name?.takeBack(this);
    _label = label;
    if (attached) label.name?.give(this, label.text);
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _label.name?.give(this, _label.text);
  }

  @override
  void detach() {
    _label.name?.takeBack(this);
    super.detach();
  }
}

class _PmLabelState extends State<PmLabel> {
  /// Whether it is on the page now, and not disabled.
  static bool _canHaveFocus(FocusNode? control) =>
      control?.parent != null && control!.canRequestFocus;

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
          child: LeadingPress(
            target: () => disabled || !_canHaveFocus(control) ? null : control,
            onPress: () => PressFromLabel.on(control!),
            child: Opacity(
              opacity: look.textOpacity(
                states: {if (disabled) LookState.disabled},
              ),
              child: _LabelText(
                name: control == null ? null : LabelName.of(control),
                text: text,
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
