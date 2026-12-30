import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Limit();

/// The application holds the text.
class _Limit extends StatefulWidget {
  const _Limit();

  @override
  State<_Limit> createState() => _LimitState();
}

class _LimitState extends State<_Limit> {
  var limit = '25.00';

  @override
  Widget build(BuildContext context) =>
      // example
      PmInputGroup(
        start: r'$',
        end: 'per day',
        input: PmInput(
          label: 'Daily limit',
          kind: PmInputKind.decimal,
          value: limit,
          onValueChange: (value) => setState(() => limit = value),
        ),
      );
  // end of example
}
