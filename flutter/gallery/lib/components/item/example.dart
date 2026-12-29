import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Setting();

/// The application holds the value.
class _Setting extends StatefulWidget {
  const _Setting();

  @override
  State<_Setting> createState() => _SettingState();
}

class _SettingState extends State<_Setting> {
  var reduce = false;

  @override
  Widget build(BuildContext context) =>
      // example
      PmItem(
        title: 'Reduce motion',
        description: 'Panels appear in place. Colours still fade.',
        actions: [
          PmSwitch(
            label: 'Reduce motion',
            checked: reduce,
            onCheckedChange: (value) => setState(() => reduce = value),
          ),
        ],
      );
  // end of example
}
