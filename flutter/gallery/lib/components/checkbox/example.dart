import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Permission();

/// The application holds the value.
class _Permission extends StatefulWidget {
  const _Permission();

  @override
  State<_Permission> createState() => _PermissionState();
}

class _PermissionState extends State<_Permission> {
  var read = true;

  @override
  Widget build(BuildContext context) =>
      // example
      PmCheckbox(
        label: 'Read files',
        description: 'Only inside the project folder.',
        checked: read,
        onCheckedChange: (value) => setState(() => read = value),
      );
  // end of example
}
