import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

/// How a text that is announced by itself comes in: a status waits until the screen reader has ended what
/// it says, and an alert does not.
enum AnnounceRole { status, alert }

/// Has a screen reader say [text] by itself, where nothing on the screen stands for it. What does stand
/// there has the role in its semantics instead, as a Badge with `live` has, and is then announced already.
void announce(
  String text,
  AnnounceRole role, {
  TextDirection direction = TextDirection.ltr,
}) {
  // An application with several windows has none that is meant without a context.
  final view = WidgetsBinding.instance.platformDispatcher.implicitView;
  if (view == null) return;
  SemanticsService.sendAnnouncement(
    view,
    text,
    direction,
    assertiveness: switch (role) {
      AnnounceRole.status => Assertiveness.polite,
      AnnounceRole.alert => Assertiveness.assertive,
    },
  );
}
