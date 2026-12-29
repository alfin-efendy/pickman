import 'package:flutter/widgets.dart';
import 'package:pickman_gallery/mounts.g.dart';

Widget withContentFixture(Map<String, Object?> options, Emit emit) =>
    mountCard(options, emit, content: const SizedBox.shrink());
