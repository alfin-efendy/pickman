import 'package:flutter/widgets.dart';

import '../../mounts.g.dart';
import 'rows.dart';

Widget withContentFixture(Map<String, Object?> options, Emit emit) =>
    mountCard(options, emit, content: const NotificationRows());
