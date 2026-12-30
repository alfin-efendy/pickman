import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

/// The Input "Daily limit" of most fixtures, with the text that the application holds. [builder] puts it into
/// its Input Group, and is given a function with which the application sets another text.
class DailyLimit extends StatefulWidget {
  const DailyLimit({
    super.key,
    this.start = '25.00',
    this.label = 'Daily limit',
    this.invalid = false,
    this.disabled = false,
    this.onEvent,
    required this.builder,
  });

  /// The text at the start.
  final String start;

  /// Null in a Field, which gives its own.
  final String? label;

  final bool invalid;
  final bool disabled;

  /// Is called with each event of the Input.
  final VoidCallback? onEvent;

  final Widget Function(Widget input, ValueChanged<String> set) builder;

  @override
  State<DailyLimit> createState() => _DailyLimitState();
}

class _DailyLimitState extends State<DailyLimit> {
  late var _value = widget.start;

  void _set(String value) => setState(() => _value = value);

  @override
  Widget build(BuildContext context) => widget.builder(
    Use(
      'input',
      child: PmInput(
        label: widget.label,
        kind: PmInputKind.decimal,
        value: _value,
        invalid: widget.invalid,
        disabled: widget.disabled,
        onValueChange: (value) {
          _set(value);
          widget.onEvent?.call();
        },
        onSubmit: widget.onEvent,
      ),
    ),
    _set,
  );
}

/// The Input Group with the Button "Reset" at its end, which sets the limit back.
Widget limitWithButton(
  Map<String, Object?> options,
  Emit emit, {
  bool disabled = false,
  VoidCallback? onEvent,
}) => DailyLimit(
  start: '40.00',
  disabled: disabled,
  onEvent: onEvent,
  builder: (input, set) => mountInputGroup(
    options,
    emit,
    input: input,
    endButtons: [
      Use(
        'reset',
        child: PmButton(
          label: 'Reset',
          variant: PmButtonVariant.secondary,
          size: PmButtonSize.sm,
          onPress: () => set('25.00'),
        ),
      ),
    ],
  ),
);

/// The same with a Badge below it that counts the events of the Input.
class CountedLimit extends StatefulWidget {
  const CountedLimit(
    this.options,
    this.emit, {
    super.key,
    this.disabled = false,
  });

  final Map<String, Object?> options;
  final Emit emit;

  /// Whether the Input is.
  final bool disabled;

  @override
  State<CountedLimit> createState() => _CountedLimitState();
}

class _CountedLimitState extends State<CountedLimit> {
  var _events = 0;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    spacing: PmTheme.of(context).space.s12,
    children: [
      limitWithButton(
        widget.options,
        widget.emit,
        disabled: widget.disabled,
        onEvent: () => setState(() => _events++),
      ),
      Use('count', child: PmBadge(label: '$_events events')),
    ],
  );
}
