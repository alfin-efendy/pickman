import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Choice();

/// The application holds the value.
class _Choice extends StatefulWidget {
  const _Choice();

  @override
  State<_Choice> createState() => _ChoiceState();
}

class _ChoiceState extends State<_Choice> {
  var send = true;

  @override
  Widget build(BuildContext context) =>
      // example
      PmCheckbox(
        label: 'Send me updates',
        checked: send,
        onCheckedChange: (value) => setState(() => send = value),
      );
  // end of example
}
