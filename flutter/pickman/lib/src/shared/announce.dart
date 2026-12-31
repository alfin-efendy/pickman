import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

/// How a text that is announced by itself comes in: a status waits until the screen reader has ended what
/// it says, and an alert does not.
enum AnnounceRole { status, alert }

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
/// It is a live region only for the update of the semantics that brings the label. With the next one it is none
/// any more, because a phone says all of a live region again as soon as that is new to it: when it was hidden or
/// covered, when the screen reader comes on, and when a neighbour changes that is merged with it. So a label that
/// comes while nobody can see it is not said later.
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
  /// Whether the next update of the semantics brings a label that is to be said.
  var _isNews = false;

  /// What ends that in the first frame after that update.
  int? _end;

  @override
  void initState() {
    super.initState();
    _tell();
  }

  @override
  void didUpdateWidget(Announced before) {
    super.didUpdateWidget(before);
    if (before.label != widget.label) _tell();
  }

  void _tell() {
    _isNews = widget.speaks && widget.label != null;
    if (!_isNews) return;
    final scheduler = SchedulerBinding.instance;
    scheduler.addPostFrameCallback((_) {
      if (!mounted) return;
      // It asks for no frame. Until the application draws one, nothing can be said again.
      _end ??= scheduler.scheduleFrameCallback(
        (_) => setState(() {
          _end = null;
          _isNews = false;
        }),
        scheduleNewFrame: false,
      );
    });
  }

  @override
  void dispose() {
    if (_end case final end?) {
      SchedulerBinding.instance.cancelFrameCallbackWithId(end);
    }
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
          liveRegion: _isNews && !kIsWeb,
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
