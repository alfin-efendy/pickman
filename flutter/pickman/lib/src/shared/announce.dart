import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

/// How a text that is announced by itself comes in: a status waits until the screen reader has ended what
/// it says, and an alert does not.
enum AnnounceRole { status, alert }

// For a text that is said and not shown, as that of a Toast, which is to come.
// ignore: unused-code
/// Has a screen reader say [text] by itself, where nothing on the screen stands for it. What does stand
/// there is an [Announced] instead, as a Badge with `live`: Android calls this one out of date since version 16.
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

/// Something on the screen, [child], for which a screen reader gets [label] and [value]. While it [speaks], a
/// label that comes or takes the place of another one is also said by itself, once.
///
/// It takes two things for that, because no engine of Flutter listens to both. The one for the web makes a live
/// region of the role status. Those for Android and iOS pass the role over and know only `liveRegion`.
///
/// It stays live for one second from the update that brings the label. During that second a phone may say it again
/// if it goes out of sight and comes back or the screen reader comes on. A change to a neighbour merged with it
/// can also repeat the whole text, on iOS as well as Android. Afterwards none of these brings it back.
class Announced extends StatefulWidget {
  const Announced({
    super.key,
    this.role,
    required this.speaks,
    required this.label,
    this.value,
    required this.child,
  });

  final SemanticsRole? role;
  final bool speaks;

  /// Null keeps all of it from a screen reader, as long as it is not known who says it. Android says nothing when
  /// a text that stands there already begins to speak, so the label has to come together with [speaks].
  final String? label;

  final String? value;
  final Widget child;

  @override
  State<Announced> createState() => _AnnouncedState();
}

class _AnnouncedState extends State<Announced> {
  // Android sends only the node id. Give TalkBack, in another process, time to ask for it. On Android 17,
  // TalkBack 16 began speaking after 25 to 55 ms, once after 250 ms. With one frame it missed seven of ten
  // changes in a trial; with one second it heard all ten. This is not a duration of the design.
  static const _timeToRead = Duration(seconds: 1);

  var _isLive = false;
  Timer? _end;

  @override
  void initState() {
    super.initState();
    _tell();
  }

  @override
  void didUpdateWidget(Announced before) {
    super.didUpdateWidget(before);
    if (before.label != widget.label || !widget.speaks) _tell();
  }

  void _tell() {
    _end?.cancel();
    _end = null;
    _isLive = !kIsWeb && widget.speaks && widget.label != null;
    if (!_isLive) return;
    // The semantics of this frame have reached the engine by then. Only the last label in it counts.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_isLive) return;
      _end ??= Timer(_timeToRead, () {
        _end = null;
        setState(() => _isLive = false);
      });
    });
  }

  @override
  void dispose() {
    _end?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Announced(:role, :label, :value, :child) = widget;
    return ExcludeSemantics(
      excluding: label == null,
      child: MergeSemantics(
        // Flutter refuses both on one node, because a browser would say the text twice. There the role is enough.
        // Everywhere else the two nodes reach the engine as one.
        child: Semantics(
          liveRegion: _isLive,
          child: Semantics(
            container: true,
            role: role,
            label: label,
            value: value,
            child: ExcludeSemantics(child: child),
          ),
        ),
      ),
    );
  }
}
