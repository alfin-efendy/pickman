import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _ThemePicker();

class _ThemePicker extends StatefulWidget {
  const _ThemePicker();

  @override
  State<_ThemePicker> createState() => _ThemePickerState();
}

class _ThemePickerState extends State<_ThemePicker> {
  String? theme = 'system';

  @override
  Widget build(BuildContext context) =>
      // example
      PmToggleGroup(
        label: 'Theme',
        items: const [
          PmToggleGroupItem(value: 'system', label: 'System'),
          PmToggleGroupItem(value: 'light', label: 'Light'),
          PmToggleGroupItem(value: 'dark', label: 'Dark'),
        ],
        value: theme,
        onValueChange: (value) => setState(() => theme = value),
      );
  // end of example
}
