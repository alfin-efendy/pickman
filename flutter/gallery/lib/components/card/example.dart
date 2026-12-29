import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Notifications();

/// The application holds the values.
class _Notifications extends StatefulWidget {
  const _Notifications();

  @override
  State<_Notifications> createState() => _NotificationsState();
}

class _NotificationsState extends State<_Notifications> {
  var answer = true;
  var ends = false;

  @override
  Widget build(BuildContext context) =>
      // example
      PmCard(
        title: 'Notifications',
        description: 'Sounds and messages on this device.',
        content: Column(
          spacing: PmTheme.of(context).space.s16,
          children: [
            PmItem(
              title: 'When the agent needs an answer',
              description: 'With a sound, also while the app is hidden.',
              actions: [
                PmSwitch(
                  label: 'When the agent needs an answer',
                  checked: answer,
                  onCheckedChange: (value) => setState(() => answer = value),
                ),
              ],
            ),
            PmItem(
              title: 'When a session ends',
              description: 'Only if it ran longer than 5 minutes.',
              actions: [
                PmSwitch(
                  label: 'When a session ends',
                  checked: ends,
                  onCheckedChange: (value) => setState(() => ends = value),
                ),
              ],
            ),
          ],
        ),
      );
  // end of example
}
