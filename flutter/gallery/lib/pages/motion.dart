// The gallery shows what stands inside the kit, which pickman.dart does not export.
// ignore_for_file: implementation_imports
import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/theme/looping.dart';
import 'package:pickman/src/theme/moving.dart';

import '../pages.dart';
import '../tiles.dart';

/// All springs and curves. Both examples move for ever, and rest under reduced motion.
final motionPage = GalleryPage('motion', [
  GalleryExample('springs', (_) => const _Springs(), moves: true),
  GalleryExample('curves', (_) => const _Curves(), moves: true),
]);

Map<String, PmSpring> _springsOf(PmMotion motion) => {
  'press': PmSpring(
    stiffness: motion.springPressStiffness,
    damping: motion.springPressDamping,
    mass: motion.springPressMass,
  ),
  'swap': PmSpring(
    stiffness: motion.springSwapStiffness,
    damping: motion.springSwapDamping,
    mass: motion.springSwapMass,
  ),
  'glide': PmSpring(
    stiffness: motion.springGlideStiffness,
    damping: motion.springGlideDamping,
    mass: motion.springGlideMass,
  ),
  'pill': PmSpring(
    stiffness: motion.springPillStiffness,
    damping: motion.springPillDamping,
    mass: motion.springPillMass,
  ),
  'unroll': PmSpring(
    stiffness: motion.springUnrollStiffness,
    damping: motion.springUnrollDamping,
    mass: motion.springUnrollMass,
  ),
  'panel': PmSpring(
    stiffness: motion.springPanelStiffness,
    damping: motion.springPanelDamping,
    mass: motion.springPanelMass,
  ),
  'sheet': PmSpring(
    stiffness: motion.springSheetStiffness,
    damping: motion.springSheetDamping,
    mass: motion.springSheetMass,
  ),
};

Map<String, PmCubic> _curvesOf(PmMotion motion) => {
  'out': motion.curveOut,
  'standard': motion.curveStandard,
  'inOut': motion.curveInOut,
};

/// One dot for each spring. All are sent to the other end at the same moment, so that the eye can
/// compare them.
class _Springs extends StatefulWidget {
  const _Springs();

  @override
  State<_Springs> createState() => _SpringsState();
}

class _SpringsState extends State<_Springs> with TickerProviderStateMixin {
  late Map<String, PmSpring> _springs;
  final _places = <String, MovingValue>{};
  Timer? _turns;
  double _end = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final theme = PmTheme.of(context);
    _springs = _springsOf(theme.motion);
    for (final name in _springs.keys) {
      _places
              .putIfAbsent(name, () => MovingValue(this, 0, MovingKind.place))
              .reduced =
          theme.reduced;
    }
    if (_end == 0) _turn();
    if (theme.reduced) {
      _turns?.cancel();
      _turns = null;
    } else {
      // Long enough for the slowest one to arrive.
      _turns ??= Timer.periodic(theme.motion.durationD300 * 4, (_) => _turn());
    }
  }

  void _turn() {
    _end = 1 - _end;
    _springs.forEach((name, spring) => _places[name]!.to(_end, spring));
  }

  @override
  void dispose() {
    _turns?.cancel();
    for (final place in _places.values) {
      place.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _Tracks([
    for (final MapEntry(key: name, value: spring) in _springs.entries)
      _Track(
        name,
        'stiffness ${number(spring.stiffness)}, damping ${number(spring.damping)}, '
        'mass ${number(spring.mass)}',
        _places[name]!,
      ),
  ]);
}

/// One dot for each curve, there and back.
class _Curves extends StatefulWidget {
  const _Curves();

  @override
  State<_Curves> createState() => _CurvesState();
}

class _CurvesState extends State<_Curves> with TickerProviderStateMixin {
  final _places = <String, LoopingValue>{};

  @override
  void dispose() {
    for (final place in _places.values) {
      place.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    return _Tracks([
      for (final MapEntry(key: name, value: curve) in _curvesOf(
        theme.motion,
      ).entries)
        _Track(
          name,
          [curve.x1, curve.y1, curve.x2, curve.y2].map(number).join(', '),
          _places.putIfAbsent(
            name,
            // Slower than anything in the kit, so that the eye can follow it.
            () => LoopingValue(
              this,
              const [0, 1, 0],
              theme.motion.durationD300 * 8,
              curve,
            ),
          )..reduced = theme.reduced,
        ),
    ]);
  }
}

class _Tracks extends StatelessWidget {
  const _Tracks(this.children);

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: PmTheme.of(context).space.s16,
    children: children,
  );
}

/// A dot on its way between the two ends of a line. [place] goes from 0 to 1, and a spring may pass
/// both.
class _Track extends StatelessWidget {
  const _Track(this.name, this.numbers, this.place);

  final String name;
  final String numbers;
  final ValueListenable<double> place;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :radius, :text) = PmTheme.of(context);
    final dot = Container(
      key: const ValueKey('dot'),
      width: space.s24,
      height: space.s24,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: colors.primaryFill,
        border: Border.all(color: colors.primaryOutline),
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: space.s2,
      children: [
        Text(name, style: text.label),
        Quiet(numbers),
        Container(
          margin: EdgeInsets.only(top: space.s4),
          decoration: BoxDecoration(
            color: colors.card,
            borderRadius: BorderRadius.circular(radius.full),
            border: Border.all(color: colors.border),
          ),
          // Room for a spring that passes its end.
          padding: EdgeInsets.symmetric(
            horizontal: space.s8,
            vertical: space.s4,
          ),
          child: LayoutBuilder(
            builder: (context, constraints) => Align(
              alignment: Alignment.centerLeft,
              heightFactor: 1,
              child: AnimatedBuilder(
                animation: place,
                builder: (context, child) => Transform.translate(
                  offset: Offset(
                    place.value * (constraints.maxWidth - space.s24),
                    0,
                  ),
                  child: child,
                ),
                child: dot,
              ),
            ),
          ),
        ),
      ],
    );
  }
}
