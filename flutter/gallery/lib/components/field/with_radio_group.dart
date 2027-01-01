import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withRadioGroupFixture(Map<String, Object?> options, Emit emit) =>
    _WithRadioGroup(options: options, emit: emit);

class _WithRadioGroup extends StatefulWidget {
  const _WithRadioGroup({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_WithRadioGroup> createState() => _WithRadioGroupState();
}

class _WithRadioGroupState extends State<_WithRadioGroup> {
  var _where = 'project';

  @override
  Widget build(BuildContext context) => mountField(
    widget.options,
    widget.emit,
    control: Use(
      'group',
      child: PmRadioGroup(
        items: const [
          PmRadioGroupItem(
            value: 'project',
            label: 'This project',
            description: r'Only in D:\work\harbour-api.',
          ),
          PmRadioGroupItem(
            value: 'everywhere',
            label: 'Everywhere',
            description: 'In every project on this device.',
          ),
        ],
        value: _where,
        onValueChange: (value) => setState(() => _where = value),
      ),
    ),
  );
}
