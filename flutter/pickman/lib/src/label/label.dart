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
  /// What a press leads to now: the control that has the focus node at this moment, if it is on the page and not
  /// disabled. The Label gives that its name, so without a key one with another text belongs to another control.
  Object? get _target {
    final PmLabel(:key, :text, :control, :disabled) = widget;
    if (disabled || control?.parent == null || !control!.canRequestFocus) {
      return null;
    }
    // The same control can get another node, just as another control can get the same one.
    return (control.context, key == null ? text : null);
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
          child: LeadingPress(
            target: () => _target,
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
