import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget limitFixture(Map<String, Object?> options, Emit emit) =>
    _Limit(options: options, emit: emit);

/// One or more digits, and after a point or a comma one or two more.
final _amount = RegExp(r'^\d+([.,]\d{1,2})?$');

/// An application that checks the amount when the user leaves the field.
class _Limit extends StatefulWidget {
  const _Limit({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_Limit> createState() => _LimitState();
}

class _LimitState extends State<_Limit> {
  late final _focus = FocusNode()..addListener(_check);
  var _value = '25.00';
  var _isWrong = false;

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  void _check() {
    if (!_focus.hasFocus) setState(() => _isWrong = !_amount.hasMatch(_value));
  }

  void _write(String value) => setState(() {
    _value = value;
    if (_amount.hasMatch(value)) _isWrong = false;
  });

  @override
  Widget build(BuildContext context) => mountField(
    {...widget.options, if (_isWrong) 'error': 'Enter an amount of 0 or more.'},
    widget.emit,
    control: Use(
      'group',
      child: PmInputGroup(
        start: r'$',
        end: 'per day',
        input: Use(
          'input',
          child: PmInput(
            kind: PmInputKind.decimal,
            value: _value,
            onValueChange: _write,
            focusNode: _focus,
          ),
        ),
      ),
    ),
  );
}
