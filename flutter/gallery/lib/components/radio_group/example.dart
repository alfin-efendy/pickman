import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Where();

/// The application holds the value.
class _Where extends StatefulWidget {
  const _Where();

  @override
  State<_Where> createState() => _WhereState();
}

class _WhereState extends State<_Where> {
  String? where = 'project';

  @override
  Widget build(BuildContext context) =>
      // example
      PmRadioGroup(
        label: 'Where',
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
        value: where,
        onValueChange: (value) => setState(() => where = value),
      );
  // end of example
}
