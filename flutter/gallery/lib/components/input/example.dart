import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Profile();

/// The application holds the text.
class _Profile extends StatefulWidget {
  const _Profile();

  @override
  State<_Profile> createState() => _ProfileState();
}

class _ProfileState extends State<_Profile> {
  var name = 'Alfina';

  @override
  Widget build(BuildContext context) =>
      // example
      PmInput(
        label: 'Name',
        value: name,
        onValueChange: (value) => setState(() => name = value),
      );
  // end of example
}
