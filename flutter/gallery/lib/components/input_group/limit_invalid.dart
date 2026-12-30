import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'daily_limit.dart';

Widget limitInvalidFixture(Map<String, Object?> options, Emit emit) =>
    DailyLimit(
      start: '-5',
      invalid: true,
      builder: (input, _) => mountInputGroup(options, emit, input: input),
    );
