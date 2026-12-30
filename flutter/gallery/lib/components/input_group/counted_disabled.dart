import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'daily_limit.dart';

Widget countedDisabledFixture(Map<String, Object?> options, Emit emit) =>
    CountedLimit(options, emit, disabled: true);
