import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withCheckboxFixture(Map<String, Object?> options, Emit emit) =>
    _WithCheckbox(options: options, emit: emit);

class _WithCheckbox extends StatefulWidget {
  const _WithCheckbox({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_WithCheckbox> createState() => _WithCheckboxState();
}

class _WithCheckboxState extends State<_WithCheckbox> {
  final _checkbox = FocusNode();
  var _checked = false;

  @override
  void dispose() {
    _checkbox.dispose();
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
        mountLabel(widget.options, widget.emit, control: _checkbox),
        Use(
          'checkbox',
          child: PmCheckbox(
            label: given.needed('text', given.text('text')),
            labelHidden: true,
            checked: _checked,
            onCheckedChange: (value) => setState(() => _checked = value),
            disabled: given.flag('disabled') ?? false,
            focusNode: _checkbox,
          ),
        ),
      ],
    );
  }
}
