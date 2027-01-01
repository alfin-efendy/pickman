import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';
import 'area.dart';

Widget textFixture(Map<String, Object?> options, Emit emit) => Area(
  height: 160,
  trigger: mountPopover(
    options,
    emit,
    trigger: const Use('trigger', child: PmButton(label: 'Settings')),
    content: Builder(
      builder: (context) {
        final PmThemeData(:colors, :text) = PmTheme.of(context);
        return Text(
          'The agent reads these rules before each session, and it follows them in every project on this device.',
          style: text.body.copyWith(color: colors.foreground),
        );
      },
    ),
  ),
);
