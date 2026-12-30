import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';
import 'area.dart';

Widget rulesFixture(Map<String, Object?> options, Emit emit) => Area(
  height: 160,
  trigger: mountPopover(
    options,
    emit,
    trigger: const Use('trigger', child: PmButton(label: 'Settings')),
    content: Builder(
      builder: (context) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: PmTheme.of(context).space.s8,
        children: [
          for (var rule = 1; rule <= 8; rule++)
            Use(
              'rule$rule',
              child: PmButton(
                label: 'Rule $rule',
                variant: PmButtonVariant.ghost,
                size: PmButtonSize.sm,
              ),
            ),
        ],
      ),
    ),
  ),
);
