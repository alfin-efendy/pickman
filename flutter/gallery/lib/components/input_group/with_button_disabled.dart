import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'daily_limit.dart';

Widget withButtonDisabledFixture(Map<String, Object?> options, Emit emit) =>
    limitWithButton(options, emit, disabled: true);
