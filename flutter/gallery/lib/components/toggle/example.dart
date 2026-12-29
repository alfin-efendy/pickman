import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Toggle();

class _Toggle extends StatefulWidget {
  const _Toggle();

  @override
  State<_Toggle> createState() => _ToggleState();
}

class _ToggleState extends State<_Toggle> {
  var bold = false;

  @override
  Widget build(BuildContext context) =>
      // example
      PmToggle(
        label: 'Bold',
        icon: PmIcon(PmIcons.pencil),
        pressed: bold,
        onPressedChange: (value) => setState(() => bold = value),
      );
  // end of example
}
