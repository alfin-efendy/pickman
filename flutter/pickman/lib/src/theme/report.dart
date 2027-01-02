import 'package:flutter/foundation.dart';

final _reported = <String>{};

/// Tells whoever builds an application that something at [place] is wrong, such as a value that is
/// not among the options. It writes one line to the console, once for each place, and only in debug
/// builds. It never throws, because the kit goes on.
void report(String place, String message) {
  if (!kDebugMode || !_reported.add(place)) return;
  try {
    debugPrint(
      'pickman: $place: $message'.replaceAll(RegExp(r'\s*\n\s*'), ' '),
    );
  } catch (_) {
    // A console that breaks down is no reason to break the application.
  }
}

// Only tests call it: an application has nothing to forget.
// ignore: unused-code
/// Lets every place report again, so that one test does not silence the next.
@visibleForTesting
void forgetReports() => _reported.clear();
