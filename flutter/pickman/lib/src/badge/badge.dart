import 'dart:math' as math;

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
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

  /// With live the badge has the role status, so a new label is announced by itself.
  final bool live;

  @override
  State<PmBadge> createState() => _PmBadgeState();
}

class _PmBadgeState extends State<PmBadge> with TickerProviderStateMixin {
  static final _spinnerMotion = BadgeLook.badgeWidthMotion;

  /// How much of the Spinner is there, from none to all of it.
  late final _spinner = MovingValue(this, widget.loading ? 1 : 0, MovingKind.place);

  /// The pulse of the opacity while loading.
  LoopingValue? _pulse;
  bool? _pulsing;

  @override
  void dispose() {
    _spinner.dispose();
    _pulse?.dispose();
    super.dispose();
  }

  void _syncPulse(bool loading, bool reduced) {
    if (loading == _pulsing) {
      _pulse?.reduced = reduced;
      return;
    }
    _pulsing = loading;
    _pulse?.dispose();
    if (loading) {
      final motion = BadgeLook.badgeOpacityMotion;
      final PmTimed(:duration, :curve) = motion.transition! as PmTimed;
      _pulse = LoopingValue(
        this,
        motion.values!,
        duration,
        curve,
      )..reduced = reduced;
    } else {
      _pulse = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final PmBadge(:label, :variant, :icon, :loading, :live) = widget;
    final theme = PmTheme.of(context);
    final look = BadgeLook(theme.colors, theme.text, theme.iconScale);
    final text = look.labelText();

    final spinnerEnd = loading ? 1.0 : 0.0;
    _spinner
      ..reduced = theme.reduced
      ..to(spinnerEnd, _spinnerMotion.transition!);
    _syncPulse(loading, theme.reduced);

    Widget badge = Surface(
      radius: look.badgeRadius(),
      fill: look.badgeFill(variant: variant),
      fillMotion: BadgeLook.badgeFillMotion.transition,
      line: look.badgeLine(variant: variant),
      lineWidth: look.badgeLineWidth(),
      child: Container(
        constraints: BoxConstraints(minHeight: look.badgeHeight()),
        padding: EdgeInsets.symmetric(horizontal: look.badgePaddingX()),
        child: Center(
          widthFactor: 1,
          heightFactor: 1,
          child: ContentColor(
            color: look.labelColor(variant: variant),
            style: text.style,
            child: ListenableBuilder(
              listenable: _spinner,
              builder: (context, _) => _content(theme, look),
            ),
          ),
        ),
      ),
    );

    if (_pulse != null) {
      badge = ListenableBuilder(
        listenable: _pulse!,
        builder: (context, child) => Opacity(
          opacity: _pulse?.value ?? 1,
          child: child,
        ),
        child: badge,
      );
    }

    return Part(
      'badge',
      child: Semantics(
        container: true,
        role: live ? SemanticsRole.status : null,
        label: label,
        value: loading ? theme.words.loading : null,
        child: ExcludeSemantics(child: badge),
      ),
    );
  }

  Widget _content(PmThemeData theme, BadgeLook look) {
    final PmBadge(:label, :icon) = widget;
    final gap = look.badgeGap();
    final share = math.max(0.0, _spinner.value);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (share > 0)
          _Slot(
            share: share,
            gap: gap,
            child: Part(
              'spinner',
              child: Transform.scale(
                scale: share,
                child: spinnerRing(theme, look.spinnerSize()),
              ),
            ),
          ),
        // With an icon, the Spinner replaces the icon while loading.
        if (icon != null && share < 1)
          _Slot(
            share: 1 - share,
            gap: gap,
            child: Part(
              'icon',
              child: IconTheme.merge(
                data: IconThemeData(size: look.iconSize()),
                child: SizedBox.square(
                  dimension: look.iconSize(),
                  child: FittedBox(child: icon),
                ),
              ),
            ),
          ),
        Flexible(
          child: Part(
            'label',
            child: Text(
              label,
              maxLines: 1,
              softWrap: false,
              overflow: TextOverflow.ellipsis,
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
