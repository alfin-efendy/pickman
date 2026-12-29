import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withActionFixture(Map<String, Object?> options, Emit emit) => mountCard(
  options,
  emit,
  action: const Use(
    'add',
    child: PmButton(
      label: 'Add command',
      variant: PmButtonVariant.outline,
      size: PmButtonSize.sm,
    ),
  ),
  content: Builder(
    builder: (context) {
      final PmThemeData(:colors, :text) = PmTheme.of(context);
      return Text(
        'None yet. The agent asks before every command.',
        style: text.body.copyWith(color: colors.mutedForeground),
      );
    },
  ),
);
