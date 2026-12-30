import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'daily_limit.dart';

Widget limitFixture(Map<String, Object?> options, Emit emit) => DailyLimit(
  builder: (input, _) => mountInputGroup(options, emit, input: input),
);
