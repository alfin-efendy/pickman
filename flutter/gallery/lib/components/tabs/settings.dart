import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget settingsFixture(Map<String, Object?> options, Emit emit) => mountTabs(
  options,
  emit,
  itemContent: (entry) => Align(
    alignment: AlignmentDirectional.centerStart,
    heightFactor: 1,
    child: switch (entry['value']) {
      'general' => const _Text('Shown to the agent and in shared sessions.'),
      'model' => const Use(
        'replace',
        child: PmButton(
          label: 'Replace',
          variant: PmButtonVariant.outline,
          size: PmButtonSize.sm,
        ),
      ),
      _ => const _Text('These run without asking.'),
    },
  ),
);

class _Text extends StatelessWidget {
  const _Text(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    return Text(
      text,
      style: theme.text.body.copyWith(color: theme.colors.foreground),
    );
  }
}
