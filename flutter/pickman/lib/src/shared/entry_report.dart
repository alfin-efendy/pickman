/// What development builds report of a group of entries.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../theme/report.dart';
import 'label_name.dart';

/// Reports two entries with one value, of which the first counts, and a chosen value that no entry has.
void reportEntries(
  String place,
  List<String> values, {
  Iterable<String> chosen = const [],
}) {
  if (!kDebugMode) return;
  final known = <String>{};
  for (final value in values) {
    if (!known.add(value)) {
      report(
        '$place, value "$value"',
        'two entries have it. The first counts.',
      );
    }
  }
  for (final value in chosen) {
    if (!known.contains(value)) {
      report('$place, value "$value"', 'no entry has it.');
    }
  }
}

/// Reports a control without any name: [name] is the one that it has from a Field or from itself, and a
/// Label may name it with [control]. That one may be built after the control, so this waits for the frame.
void reportNoName(String place, String? name, FocusNode? control) {
  if (!kDebugMode || name != null) return;
  WidgetsBinding.instance.addPostFrameCallback((_) {
    if (control != null && LabelName.of(control).text != null) return;
    report(
      place,
      'it has no label, no Label names it, and no Field is around it.',
    );
  });
}
