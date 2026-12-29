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
  final _group = FocusNode();
  var _value = 'balanced';

  @override
  void dispose() {
    _group.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final given = CaseOptions(widget.options);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      spacing: PmTheme.of(context).space.s12,
      children: [
        mountLabel(widget.options, widget.emit, control: _group),
        Use(
          'group',
          child: PmRadioGroup(
            label: given.needed('text', given.text('text')),
            items: const [
              PmRadioGroupItem(value: 'quick', label: 'Quick'),
              PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
              PmRadioGroupItem(value: 'deep', label: 'Deep'),
            ],
            value: _value,
            onValueChange: (value) => setState(() => _value = value),
            disabled: given.flag('disabled') ?? false,
            focusNode: _group,
          ),
        ),
      ],
    );
  }
}
