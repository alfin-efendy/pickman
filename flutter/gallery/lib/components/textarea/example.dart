import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Rules();

/// The application holds the text.
class _Rules extends StatefulWidget {
  const _Rules();

  @override
  State<_Rules> createState() => _RulesState();
}

class _RulesState extends State<_Rules> {
  var instructions =
      'Answer in Indonesian. Say what you will change before you change it, and run the tests afterwards.';

  @override
  Widget build(BuildContext context) =>
      // example
      PmTextarea(
        label: 'Instructions for every session',
        value: instructions,
        onValueChange: (value) => setState(() => instructions = value),
      );
  // end of example
}
