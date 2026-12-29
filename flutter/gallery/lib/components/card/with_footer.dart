import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';
import 'rows.dart';

Widget withFooterFixture(Map<String, Object?> options, Emit emit) => mountCard(
  options,
  emit,
  content: const NotificationRows(),
  footer: const Use('save', child: PmButton(label: 'Save changes')),
);
