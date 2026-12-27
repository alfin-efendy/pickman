import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../shared/field_scope.dart';
import '../shared/look.dart';
import '../shared/part.dart';
import '../shared/press.dart';
import '../shared/surface.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Turns one setting on or off at once, as in
/// `PmSwitch(label: 'Reduce motion', checked: reduce, onCheckedChange: setReduce)`.
class PmSwitch extends StatefulWidget {
  const PmSwitch({
    super.key,
    required this.label,
    this.checked = SwitchDefaults.checked,
    this.onCheckedChange,
    this.disabled = SwitchDefaults.disabled,
    this.focusNode,
  });

  /// The accessible name. The visible text stands beside the switch.
  final String label;

  final bool checked;

  /// Is told the new value when the user changes it.
  final ValueChanged<bool>? onCheckedChange;

  final bool disabled;

  /// The focus of the switch. Without one, it makes its own.
  final FocusNode? focusNode;

  @override
  State<PmSwitch> createState() => _PmSwitchState();
}

class _PmSwitchState extends State<PmSwitch>
    with SingleTickerProviderStateMixin {
  static final _way = SwitchLook.thumbXMotion;

  double get _end => widget.checked ? _way.to! : _way.from!;

  /// How far the thumb is from the start of the track.
  late final _thumb = MovingValue(this, _end, MovingKind.place);

  /// What the last press asked for, until the next frame shows whether the application follows.
  bool? _asked;

  @override
  void dispose() {
    _thumb.dispose();
    super.dispose();
  }

  void _press() {
    // A second press may come before the first one has reached [PmSwitch.checked].
    final next = !(_asked ?? widget.checked);
    setState(() => _asked = next);
    widget.onCheckedChange?.call(next);
  }

  @override
  Widget build(BuildContext context) {
    _asked = null;
    final PmSwitch(:checked, :disabled) = widget;
    final theme = PmTheme.of(context);
    final field = FieldScope.of(context);
    final look = SwitchLook(theme.colors, theme.text);
    final choices = {if (checked) LookChoice.checked};
    _thumb
      ..reduced = theme.reduced
      ..to(_end, _way.transition!);
    final toTheEnd = switch (Directionality.of(context)) {
      TextDirection.ltr => 1,
      TextDirection.rtl => -1,
    };

    return Part(
      'track',
      // Where a parent stretches the switch, its track and its press area keep their size.
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        widthFactor: 1,
        heightFactor: 1,
        child: Pressable(
          least: look.pressArea(),
          disabled: disabled || field.disabled,
          focusNode: widget.focusNode,
          keys: const [LogicalKeyboardKey.space],
          onPress: _press,
          semantics: SemanticsProperties(
            toggled: checked,
            label: widget.label,
            hint: field.hint,
            isRequired: field.required ? true : null,
            validationResult: field.invalid
                ? SemanticsValidationResult.invalid
                : SemanticsValidationResult.none,
          ),
          builder: (context, states) => Opacity(
            opacity: look.trackOpacity(
              // A Field dims all that stands in it.
              states: {if (disabled && !field.disabled) LookState.disabled},
            ),
            child: Surface(
              radius: look.trackRadius(),
              fill: look.trackFill(choices: choices),
              fillMotion: SwitchLook.trackFillMotion.transition,
              line: look.trackLine(choices: choices),
              lineWidth: look.trackLineWidth(),
              ring: look.trackRing(states: states),
              ringWidth: look.trackRingWidth(),
              ringGap: look.trackRingGap(),
              child: Container(
                width: look.trackWidth(),
                height: look.trackHeight(),
                padding: EdgeInsets.symmetric(horizontal: look.trackPaddingX()),
                alignment: AlignmentDirectional.centerStart,
                child: AnimatedBuilder(
                  animation: _thumb,
                  builder: (context, thumb) => Transform.translate(
                    offset: Offset(toTheEnd * _thumb.value, 0),
                    child: thumb,
                  ),
                  child: Part(
                    'thumb',
                    child: PressScale(
                      scale: look.thumbScale(states: states),
                      motion: SwitchLook.thumbScaleMotion,
                      child: Surface(
                        radius: look.thumbRadius(),
                        fill: look.thumbFill(choices: choices),
                        child: SizedBox.square(dimension: look.thumbSize()),
                      ),
                    ),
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
