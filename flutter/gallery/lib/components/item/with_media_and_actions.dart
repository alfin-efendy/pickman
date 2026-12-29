import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget withMediaAndActionsFixture(Map<String, Object?> options, Emit emit) =>
    mountItem(
      options,
      emit,
      media: Builder(
        builder: (context) => DefaultTextStyle.merge(
          style: TextStyle(color: PmTheme.of(context).colors.mutedForeground),
          child: const PmIcon(PmIcons.search),
        ),
      ),
      actions: const [
        Use(
          'change',
          child: PmButton(
            label: 'Change',
            variant: PmButtonVariant.outline,
            size: PmButtonSize.sm,
          ),
        ),
      ],
    );
