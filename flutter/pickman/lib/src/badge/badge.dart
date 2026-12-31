import 'dart:math' as math;

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../shared/announce.dart';
import '../shared/cut_text.dart';
import '../shared/exchange.dart';
import '../shared/icon_slot.dart';
import '../shared/part.dart';
import '../shared/surface.dart';
import '../shared/text_style.dart';
import '../spinner/spinner.dart';
import '../theme/looping.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// A short status or a category, as in `PmBadge(label: 'New', variant: PmBadgeVariant.primary)`.
class PmBadge extends StatefulWidget {
  const PmBadge({
    super.key,
    required this.label,
    this.variant = BadgeDefaults.variant,
    this.icon,
    this.loading = BadgeDefaults.loading,
    this.live = BadgeDefaults.live,
  });

  /// The visible text.
  final String label;

  final PmBadgeVariant variant;

  /// Before the label, in its colour.
  final Widget? icon;

  /// While it loads, the badge pulses.
  final bool loading;

  /// With live the badge has the role status, so a new label is announced by itself. The one that it comes
  /// with is not.
  final bool live;

  @override
  State<PmBadge> createState() => _PmBadgeState();
}

class _PmBadgeState extends State<PmBadge> with TickerProviderStateMixin {
  /// How much of the Spinner is there, from none to all of it. The width of the badge follows it.
  late final _spinner = MovingValue(
    this,
    widget.loading ? 1 : 0,
    MovingKind.place,
  );

  /// Whether the label came while the badge was live and stood there already.
  var _isNews = false;

  /// The opacity while it loads.
  LoopingValue? _pulse;

  @override
  void initState() {
    super.initState();
    _startOrStop();
  }

  @override
  void didUpdateWidget(PmBadge before) {
    super.didUpdateWidget(before);
    if (before.loading != widget.loading) _startOrStop();
    if (before.label != widget.label || !widget.live) _isNews = widget.live;
  }

  void _startOrStop() {
    _pulse?.dispose();
    _pulse = null;
    if (!widget.loading) return;
    final motion = BadgeLook.badgeOpacityMotion;
    final PmTimed(:duration, :curve) = motion.transition! as PmTimed;
    _pulse = LoopingValue(this, motion.values!, duration, curve);
  }

  @override
  void dispose() {
    _spinner.dispose();
    _pulse?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final PmBadge(:label, :variant, :loading, :live) = widget;
    final theme = PmTheme.of(context);
    final look = BadgeLook(theme.colors, theme.text, theme.iconScale);
    _pulse?.reduced = theme.reduced;
    _spinner
      ..reduced = theme.reduced
      ..to(loading ? 1 : 0, BadgeLook.badgeWidthMotion.transition!);

    // Where a parent stretches the badge, it is as wide as its content.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: Part(
        'badge',
        child: Announced(
          role: live ? SemanticsRole.status : null,
          speaks: _isNews,
          label: label,
          value: loading ? theme.words.loading : null,
          child: ListenableBuilder(
            listenable: Listenable.merge([_pulse]),
            builder: (context, child) =>
                Opacity(opacity: _pulse?.value ?? 1, child: child),
            child: Surface(
              radius: look.badgeRadius(),
              fill: look.badgeFill(variant: variant),
              fillMotion: BadgeLook.badgeFillMotion.transition,
              line: look.badgeLine(variant: variant),
              lineMotion: BadgeLook.badgeLineMotion.transition,
              lineWidth: look.badgeLineWidth(),
              child: Container(
                constraints: BoxConstraints(minHeight: look.badgeHeight()),
                padding: EdgeInsets.symmetric(horizontal: look.badgePaddingX()),
                child: Center(
                  widthFactor: 1,
                  heightFactor: 1,
                  child: ContentColor(
                    color: look.labelColor(variant: variant),
                    motion: BadgeLook.labelColorMotion.transition,
                    style: look.labelText().style.copyWith(
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                    child: ListenableBuilder(
                      listenable: _spinner,
                      builder: (context, _) => _content(theme, look),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// The Spinner or the icon, and the label.
  Widget _content(PmThemeData theme, BadgeLook look) {
    final PmBadge(:label, :icon) = widget;
    final gap = look.badgeGap();
    // On its way back the spring goes a little further than its end.
    final share = math.max(0.0, _spinner.value);
    final line = look.labelText().lineAt(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (share > 0)
          _Slot(
            share: share,
            gap: gap,
            child: Part(
              'spinner',
              child: spinnerRing(theme, look.spinnerSize()),
            ),
          ),
        // The Spinner takes the place of the icon and pushes it out.
        if (icon != null && share < 1)
          _Slot(
            share: 1 - share,
            gap: gap,
            child: Part('icon', child: IconSlot(icon, size: look.iconSize())),
          ),
        Flexible(
          child: Part(
            'label',
            child: Exchange(
              id: label,
              leave: BadgeLook.labelYWhenTheOldLabelLeavesMotion,
              enter: BadgeLook.labelYWhenTheNewLabelEntersMotion,
              fades: (
                leave: BadgeLook.labelOpacityWhenTheOldLabelLeavesMotion,
                enter: BadgeLook.labelOpacityWhenTheNewLabelEntersMotion,
              ),
              width: BadgeLook.badgeWidthMotion,
              // Up to the edges of the badge.
              room: math.max(0, look.badgeHeight() - line) / 2,
              child: CutText(label),
            ),
          ),
        ),
      ],
    );
  }
}

/// The room of [child] and the [gap] behind it. Of each, [share] is there, and the rest of the child
/// is cut off.
class _Slot extends StatelessWidget {
  const _Slot({required this.share, required this.gap, required this.child});

  final double share;
  final double gap;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsetsDirectional.only(end: gap * share),
    child: ClipRect(
      clipBehavior: share < 1 ? Clip.hardEdge : Clip.none,
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        widthFactor: share,
        heightFactor: 1,
        child: child,
      ),
    ),
  );
}
