import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';
import 'daily_limit.dart';

Widget limitInAFieldFixture(Map<String, Object?> options, Emit emit) =>
    DailyLimit(
      label: null,
      builder: (input, _) => Use(
        'field',
        child: PmField(
          label: 'Daily limit',
          description: 'Sessions stop at this amount.',
          control: mountInputGroup(options, emit, input: input),
        ),
      ),
    );
