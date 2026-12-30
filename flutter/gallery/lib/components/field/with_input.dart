import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withInputFixture(Map<String, Object?> options, Emit emit) =>
    _WithInput(options: options, emit: emit);

class _WithInput extends StatefulWidget {
  const _WithInput({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_WithInput> createState() => _WithInputState();
}

class _WithInputState extends State<_WithInput> {
  var _name = 'Alfina';

  @override
  Widget build(BuildContext context) => mountField(
    widget.options,
    widget.emit,
    control: Use(
      'input',
      child: PmInput(
        value: _name,
        onValueChange: (value) => setState(() => _name = value),
      ),
    ),
  );
}
