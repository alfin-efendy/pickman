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
  final _focus = FocusNode();
  var checked = false;

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final given = CaseOptions(widget.options);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        PmLabel(
          text: given.needed('text', given.text('text')),
          control: _focus,
          disabled: given.flag('disabled') ?? false,
        ),
        const SizedBox(height: 12),
        Use(
          'checkbox',
          child: PmCheckbox(
            label: 'Accept terms',
            labelHidden: true,
            checked: checked,
            onCheckedChange: (value) => setState(() => checked = value),
            focusNode: _focus,
          ),
        ),
      ],
    );
  }
}
