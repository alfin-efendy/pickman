import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget keyFixture(Map<String, Object?> options, Emit emit) => mountInputGroup(
  options,
  emit,
  input: const Use(
    'input',
    child: PmInput(
      label: 'API key',
      mono: true,
      readOnly: true,
      value: 'hk-•••••••••7f2c',
    ),
  ),
  endButtons: const [
    Use(
      'show',
      child: PmButton(
        label: 'Show key',
        variant: PmButtonVariant.ghost,
        size: PmButtonSize.iconSm,
        icon: PmIcon(PmIcons.eye),
      ),
    ),
    Use(
      'replace',
      child: PmButton(
        label: 'Replace',
        variant: PmButtonVariant.secondary,
        size: PmButtonSize.sm,
      ),
    ),
  ],
);
