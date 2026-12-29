import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _SpeedPicker();

class _SpeedPicker extends StatefulWidget {
  const _SpeedPicker();

  @override
  State<_SpeedPicker> createState() => _SpeedPickerState();
}

class _SpeedPickerState extends State<_SpeedPicker> {
  String? speed = 'balanced';

  @override
  Widget build(BuildContext context) =>
      // example
      PmRadioGroup(
        label: 'Speed',
        items: const [
          PmRadioGroupItem(value: 'quick', label: 'Quick'),
          PmRadioGroupItem(value: 'balanced', label: 'Balanced'),
          PmRadioGroupItem(value: 'thorough', label: 'Thorough'),
        ],
        value: speed,
        onValueChange: (value) => setState(() => speed = value),
      );
  // end of example
}
