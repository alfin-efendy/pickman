import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';
import 'area.dart';

Widget settingsFixture(Map<String, Object?> options, Emit emit) => Area(
  height: 320,
  trigger: mountPopover(
    options,
    emit,
    trigger: const Use('trigger', child: PmButton(label: 'Settings')),
    content: Builder(
      builder: (context) => Row(
        mainAxisSize: MainAxisSize.min,
        spacing: PmTheme.of(context).space.s8,
        children: const [
          Flexible(
            child: Use(
              'reset',
              child: PmButton(
                label: 'Reset',
                variant: PmButtonVariant.outline,
                size: PmButtonSize.sm,
              ),
            ),
          ),
          Flexible(
            child: Use(
              'apply',
              child: PmButton(label: 'Apply', size: PmButtonSize.sm),
            ),
          ),
        ],
      ),
    ),
  ),
  corner: const Use(
    'outside',
    child: PmButton(
      label: 'Outside',
      variant: PmButtonVariant.ghost,
      size: PmButtonSize.sm,
    ),
  ),
);
