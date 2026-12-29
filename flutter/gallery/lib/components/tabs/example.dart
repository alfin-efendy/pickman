import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Settings();

/// The application holds the value.
class _Settings extends StatefulWidget {
  const _Settings();

  @override
  State<_Settings> createState() => _SettingsState();
}

class _SettingsState extends State<_Settings> {
  var tab = 'general';

  @override
  Widget build(BuildContext context) =>
      // example
      PmTabs(
        label: 'Settings',
        items: const [
          PmTabsItem(
            value: 'general',
            label: 'General',
            content: PmTypography(
              text: 'Shown to the agent and in shared sessions.',
            ),
          ),
          PmTabsItem(
            value: 'model',
            label: 'Model',
            content: Align(
              alignment: AlignmentDirectional.centerStart,
              heightFactor: 1,
              child: PmButton(
                label: 'Replace',
                variant: PmButtonVariant.outline,
                size: PmButtonSize.sm,
              ),
            ),
          ),
          PmTabsItem(
            value: 'permissions',
            label: 'Permissions',
            content: PmTypography(text: 'These run without asking.'),
          ),
        ],
        value: tab,
        onValueChange: (value) => setState(() => tab = value),
      );
  // end of example
}
