import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withSwitchFixture(Map<String, Object?> options, Emit emit) =>
    _WithSwitch(options: options, emit: emit);

class _WithSwitch extends StatefulWidget {
  const _WithSwitch({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_WithSwitch> createState() => _WithSwitchState();
}

class _WithSwitchState extends State<_WithSwitch> {
  var _checked = false;

  @override
  Widget build(BuildContext context) => mountItem(
    widget.options,
    widget.emit,
    actions: [
      Use(
        'setting',
        child: PmSwitch(
          label: CaseOptions(widget.options).text('title') ?? '',
          checked: _checked,
          onCheckedChange: (value) => setState(() => _checked = value),
        ),
      ),
    ],
  );
}
