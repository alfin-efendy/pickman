import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/text_style.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Finds the render object that handles taps for the control and invokes it.
void _performTap(FocusNode node) {
  final context = node.context;
  if (context == null) return;
  // Walk the render tree upward from the focus node to find the
  // RenderSemanticsAnnotations with an onTap handler.
  var render = context.findRenderObject();
  while (render != null) {
    if (render is RenderSemanticsAnnotations) {
      final handler = render.properties.onTap;
      if (handler != null) {
        handler();
        return;
      }
    }
    render = render.parent;
  }
}

/// The visible name of a control, as in `PmLabel(text: 'Email', control: focusNode)`.
/// A press on it gives the control the focus.
class PmLabel extends StatelessWidget {
  const PmLabel({
    super.key,
    required this.text,
    this.control,
    this.disabled = LabelDefaults.disabled,
  });

  /// The text that is shown.
  final String text;

  /// The control it names. A press on the label gives it the focus.
  final FocusNode? control;

  final bool disabled;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = LabelLook(theme.colors, theme.text, theme.iconScale);
    final textStyle = look.textText();

    return Part(
      'text',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        excludeFromSemantics: true,
        onTap: disabled
            ? null
            : () {
                if (control case final node?) {
                  // Give the control the focus and invoke its tap, so a Checkbox checks and a
                  // Switch toggles. The tap goes through the semantics tree, as a screen reader would.
                  node.requestFocus();
                  _performTap(node);
                }
              },
        child: Opacity(
          opacity: look.textOpacity(states: {if (disabled) LookState.disabled}),
          child: Text(
            text,
            style: textStyle.style.copyWith(color: look.textColor()),
          ),
        ),
      ),
    );
  }
}
