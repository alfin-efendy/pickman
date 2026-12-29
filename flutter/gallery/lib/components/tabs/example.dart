import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _SettingsTabs();

class _SettingsTabs extends StatefulWidget {
  const _SettingsTabs();

  @override
  State<_SettingsTabs> createState() => _SettingsTabsState();
}

class _SettingsTabsState extends State<_SettingsTabs> {
  String? value = 'general';

  @override
  Widget build(BuildContext context) =>
      // example
      PmTabs(
        label: 'Settings',
        items: [
          PmTabsItem(
            value: 'general',
            label: 'General',
            content: const Padding(
              padding: EdgeInsets.all(16),
              child: Text('General settings'),
            ),
          ),
          PmTabsItem(
            value: 'model',
            label: 'Model',
            content: const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Model settings'),
            ),
          ),
          PmTabsItem(
            value: 'keys',
            label: 'Keys',
            content: const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Key bindings'),
            ),
          ),
        ],
        value: value,
        onValueChange: (value) => setState(() => this.value = value),
      );
  // end of example
}
