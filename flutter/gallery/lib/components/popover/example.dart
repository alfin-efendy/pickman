import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../live_page.dart';
import 'area.dart';

Widget example(BuildContext context) => const _Settings();

/// The application holds whether it is open.
class _Settings extends StatefulWidget {
  const _Settings();

  @override
  State<_Settings> createState() => _SettingsState();
}

class _SettingsState extends State<_Settings> {
  late var open = LivePage.opensPanels(context);

  @override
  Widget build(BuildContext context) => Area(
    height: 320,
    trigger: _popover(),
    corner: const PmButton(
      label: 'Outside',
      variant: PmButtonVariant.ghost,
      size: PmButtonSize.sm,
    ),
  );

  Widget _popover() =>
      // example
      PmPopover(
        open: open,
        onOpenChange: (value) => setState(() => open = value),
        trigger: const PmButton(label: 'Settings'),
        label: 'Settings',
        content: const Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 8,
          children: [
            Flexible(
              child: PmButton(
                label: 'Reset',
                variant: PmButtonVariant.outline,
                size: PmButtonSize.sm,
              ),
            ),
            Flexible(
              child: PmButton(label: 'Apply', size: PmButtonSize.sm),
            ),
          ],
        ),
      );
  // end of example
}
