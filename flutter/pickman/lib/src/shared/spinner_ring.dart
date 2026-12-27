import 'dart:math' as math;

import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../theme/looping.dart';
import '../theme/theme.dart';
import 'look.dart';

/// What the contract of Spinner says of its ring. [SpinnerRing] is given it, because nothing in
/// `shared` can read the look of a component that uses it.
class RingLook {
  const RingLook({
    required this.trackWidth,
    required this.trackOpacity,
    required this.arcWidth,
    required this.arcOpacity,
    required this.turn,
    required this.pulse,
  });

  final double trackWidth;
  final double trackOpacity;
  final double arcWidth;
  final double arcOpacity;

  /// Its turn, in degrees.
  final LookMotion turn;

  /// Its opacity under reduced motion, instead of the turn.
  final LookMotion pulse;
}

/// The ring of a Spinner alone, in the colour of the text around it. It says nothing to a screen
/// reader, so a component that is busy shows it and announces that itself. `spinnerRing` in
/// `spinner/spinner.dart` gives one with the look of Spinner.
class SpinnerRing extends StatefulWidget {
  const SpinnerRing({super.key, required this.size, required this.look});

  /// Its width and its height.
  final double size;
  final RingLook look;

  @override
  State<SpinnerRing> createState() => _SpinnerRingState();
}

class _SpinnerRingState extends State<SpinnerRing>
    with TickerProviderStateMixin {
  bool? _reduced;

  /// The turn, or under reduced motion the pulse.
  LoopingValue? _loop;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduced = PmTheme.of(context).reduced;
    if (reduced == _reduced) return;
    _reduced = reduced;
    _loop?.dispose();
    final motion = reduced ? widget.look.pulse : widget.look.turn;
    final PmTimed(:duration, :curve) = motion.transition! as PmTimed;
    _loop = LoopingValue(
      this,
      motion.values ?? [motion.from!, motion.to!],
      duration,
      curve,
      keep: true,
    );
  }

  @override
  void dispose() {
    _loop?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(widget.size),
    painter: _RingPainter(
      look: widget.look,
      color:
          DefaultTextStyle.of(context).style.color ??
          PmTheme.of(context).colors.foreground,
      turn: _reduced! ? null : _loop,
      pulse: _reduced! ? _loop : null,
    ),
  );
}

class _RingPainter extends CustomPainter {
  _RingPainter({
    required this.look,
    required this.color,
    required this.turn,
    required this.pulse,
  }) : super(repaint: turn ?? pulse);

  final RingLook look;
  final Color color;
  final LoopingValue? turn;
  final LoopingValue? pulse;

  static const _quarter = math.pi / 2;

  @override
  void paint(Canvas canvas, Size size) {
    // The arc begins at the top.
    final start = (turn?.value ?? 0) * math.pi / 180 - _quarter;
    final opacity = pulse?.value ?? 1;
    void arc(double from, double sweep, double width, double share) =>
        canvas.drawArc(
          (Offset.zero & size).deflate(width / 2),
          from,
          sweep,
          false,
          Paint()
            ..color = color.withValues(alpha: color.a * share * opacity)
            ..style = PaintingStyle.stroke
            ..strokeWidth = width,
        );
    // The track leaves out the quarter of the arc, which would be darker on it once the colour is
    // see-through.
    arc(start + _quarter, 3 * _quarter, look.trackWidth, look.trackOpacity);
    arc(start, _quarter, look.arcWidth, look.arcOpacity);
  }

  @override
  bool shouldRepaint(_RingPainter before) =>
      look != before.look ||
      color != before.color ||
      turn != before.turn ||
      pulse != before.pulse;
}
