/// Whether there is a text to paste, for the one field that the user is in.
library;

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Asks the system whether the clipboard holds a text, and reads none. Of several questions only the last one
/// counts, whatever order the answers come in. The notifier of Flutter takes them as they come.
///
/// While [isOn] it asks again when the user comes back from another application.
class ClipboardWatch with WidgetsBindingObserver {
  ClipboardWatch(this.onAnswer);

  /// Is called with each answer that counts, and when a new question makes the last one void.
  final VoidCallback onAnswer;

  /// What the last answer said.
  bool get hasText => _hasText;

  // A browser asks the user for a permission, so nobody asks there. There may always be a text.
  var _hasText = kIsWeb;

  /// Whether the last question has its answer.
  bool get isKnown => kIsWeb || _isKnown;
  var _isKnown = false;

  Object? _question;

  bool get isOn => _isOn;
  var _isOn = false;
  set isOn(bool value) {
    if (value == _isOn) return;
    _isOn = value;
    if (value) {
      WidgetsBinding.instance.addObserver(this);
      ask();
    } else {
      WidgetsBinding.instance.removeObserver(this);
      _question = null;
      _isKnown = false;
    }
  }

  void ask() {
    if (_isOn && !kIsWeb) unawaited(_ask());
  }

  Future<void> _ask() async {
    final question = _question = Object();
    _isKnown = false;
    var hasText = false;
    try {
      hasText = await Clipboard.hasStrings();
    } catch (exception, stack) {
      reportClipboardError(exception, stack, 'while asking for a text');
    }
    if (question != _question) return;
    _hasText = hasText;
    _isKnown = true;
    onAnswer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    ask();
    onAnswer();
  }
}

/// The text in the clipboard, or null when there is none to paste.
Future<String?> textInClipboard() async {
  try {
    final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text;
    return text == null || text.isEmpty ? null : text;
  } catch (exception, stack) {
    reportClipboardError(exception, stack, 'while pasting a text');
    return null;
  }
}

void reportClipboardError(Object exception, StackTrace stack, String context) =>
    FlutterError.reportError(
      FlutterErrorDetails(
        exception: exception,
        stack: stack,
        library: 'pickman',
        context: ErrorDescription(context),
      ),
    );
