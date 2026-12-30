import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'daily_limit.dart';

Widget countedFixture(Map<String, Object?> options, Emit emit) =>
    CountedLimit(options, emit);
