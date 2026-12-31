import 'package:flutter/foundation.dart';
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

/// Something on the screen, [child], for which a screen reader gets [label] and [value]. While it [speaks], the
/// label is also said by itself: when it is new on the screen, and each time that it is another one. It is not
/// said again when its page comes back from under another one.
///
/// It takes two things for that, because no engine of Flutter listens to both. The one for the web makes a live
/// region of the role status. Those for Android and iOS pass the role over and know only `liveRegion`.
///
/// Android says nothing when a text that stands there already begins to speak. So one that does not know yet
/// whether it speaks is left out of the semantics until it does.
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
  final String label;
  final String? value;
  final Widget child;

  @override
  State<Announced> createState() => _AnnouncedState();
}

class _AnnouncedState extends State<Announced> {
  /// The label that is live now, on a page that can be read.
  String? _saying;

  /// The label that was live when its page was covered or hidden. A phone forgets it then.
  String? _said;

  @override
  Widget build(BuildContext context) {
    final Announced(:role, :label, :value, :child) = widget;
    final isShown =
        TickerMode.valuesOf(context).enabled &&
        (ModalRoute.isCurrentOf(context) ?? true);
    if (label != _said) _said = !isShown && label == _saying ? label : null;
    final speaks = widget.speaks && label != _said;
    _saying = speaks && isShown ? label : null;
    return MergeSemantics(
      // Flutter refuses both on one node, because a browser would say the text twice. There the role is enough.
      // Everywhere else the two nodes reach the engine as one.
      child: Semantics(
        liveRegion: speaks && !kIsWeb,
        child: Semantics(
          container: true,
          role: role,
          label: label,
          value: value,
          child: ExcludeSemantics(child: child),
        ),
      ),
    );
  }
}
