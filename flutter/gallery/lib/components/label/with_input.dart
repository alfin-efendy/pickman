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
  final _input = FocusNode();
  var _value = '';

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final given = CaseOptions(widget.options);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      spacing: PmTheme.of(context).space.s6,
      children: [
        mountLabel(widget.options, widget.emit, control: _input),
        Use(
          'input',
          child: PmInput(
            label: given.needed('text', given.text('text')),
            value: _value,
            onValueChange: (value) => setState(() => _value = value),
            disabled: given.flag('disabled') ?? false,
            focusNode: _input,
          ),
        ),
      ],
    );
  }
}
