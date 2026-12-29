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
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :text) = PmTheme.of(context);
    final body = text.body.copyWith(color: colors.foreground);
    return
    // example
    PmTabs(
      label: 'Settings',
      items: [
        PmTabsItem(
          value: 'general',
          label: 'General',
          content: Text(
            'Shown to the agent and in shared sessions.',
            style: body,
          ),
        ),
        const PmTabsItem(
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
          content: Text('These run without asking.', style: body),
        ),
      ],
      value: tab,
      onValueChange: (value) => setState(() => tab = value),
    );
    // end of example
  }
}
