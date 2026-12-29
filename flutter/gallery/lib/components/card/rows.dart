import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../use.dart';

/// The two rows of the fixtures `with-content` and `with-footer`. A press on a Switch changes it.
class NotificationRows extends StatefulWidget {
  const NotificationRows({super.key});

  @override
  State<NotificationRows> createState() => _NotificationRowsState();
}

class _NotificationRowsState extends State<NotificationRows> {
  var _answer = true;
  var _ends = false;

  @override
  Widget build(BuildContext context) => Column(
    // The gap of the part `content`. In Dart the content is one widget, so its entries bring it along.
    spacing: PmTheme.of(context).space.s16,
    children: [
      _Row(
        use: 'answer',
        title: 'When the agent needs an answer',
        description: 'With a sound, also while the app is hidden.',
        checked: _answer,
        onChange: (value) => setState(() => _answer = value),
      ),
      _Row(
        use: 'ends',
        title: 'When a session ends',
        description: 'Only if it ran longer than 5 minutes.',
        checked: _ends,
        onChange: (value) => setState(() => _ends = value),
      ),
    ],
  );
}

class _Row extends StatelessWidget {
  const _Row({
    required this.use,
    required this.title,
    required this.description,
    required this.checked,
    required this.onChange,
  });

  final String use;
  final String title;
  final String description;
  final bool checked;
  final ValueChanged<bool> onChange;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :text) = PmTheme.of(context);
    return Row(
      spacing: space.s16,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: space.s2,
            children: [
              Text(title, style: text.label.copyWith(color: colors.foreground)),
              Text(
                description,
                style: text.caption.copyWith(color: colors.mutedForeground),
              ),
            ],
          ),
        ),
        Use(
          use,
          child: PmSwitch(
            label: title,
            checked: checked,
            onCheckedChange: onChange,
          ),
        ),
      ],
    );
  }
}
