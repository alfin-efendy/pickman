/// What every generated `look.g.dart` is written in: the states and the choices that change a value,
/// a text style and a movement. Nothing here leaves the package.
library;

import '../behavior/spring.dart';
import '../tokens/value.dart';

/// A state of a part. Several can hold at once. A value then takes the last one that it names, in
/// this order.
enum LookState { hover, active, pressed, focus, error, loading, disabled }

/// How a part is chosen. Several can hold at once, with the same rule as in [LookState].
enum LookChoice { checked, mixed, selected, open }

/// A text style of the tokens. [line] is the height of a line, and [tracking] is a share of [size].
class LookText {
  const LookText({
    required this.family,
    required this.size,
    required this.line,
    required this.weight,
    required this.tracking,
  });

  final List<String> family;
  final double size;
  final double line;
  final int weight;
  final double tracking;
}

/// What becomes of a movement under reduced motion: it goes to its end at once, it stays as it is,
/// or the pulse of the Spinner stands in for it.
enum LookReduced { jump, keep, pulse }

/// What [LookMotion.from], [LookMotion.to] and [LookMotion.values] count in: pixels, shares of the
/// natural size, where 1 is all of it, or nothing, as for a scale, an opacity or a turn in degrees.
enum LookUnit { px, share, none }

/// One movement of a part.
class LookMotion {
  const LookMotion({
    required this.unit,
    required this.reduced,
    this.transition,
    this.follows,
    this.from,
    this.to,
    this.values,
    this.at,
    this.delay = Duration.zero,
    this.loop = false,
  });

  /// The curve of a movement that goes evenly.
  static const PmCubic linear = PmCubic(0, 0, 1, 1);

  final LookUnit unit;
  final LookReduced reduced;

  /// How it goes. Null when it [follows] another movement.
  final PmTransition? transition;

  /// The movement whose progress this one takes, instead of a time of its own.
  final LookMotion? follows;

  /// Where it begins. Null: at the value the part has.
  final double? from;

  /// Where it ends. Null: at the natural value of the part.
  final double? to;

  /// The values it passes through, with straight lines between them, instead of [from] and [to].
  final List<double>? values;

  /// When it reaches each of [values], as a share of the whole. Null: evenly.
  final List<double>? at;

  final Duration delay;

  /// It begins again at its end. Its curve then runs once between two of [values].
  final bool loop;

  /// Where one of [values] has brought it at a [share] of the way through them all.
  double valueAt(double share) {
    final values = this.values!;
    final last = values.length - 1;
    double reached(int index) => at?[index] ?? index / last;
    var index = 0;
    while (index < last - 1 && share >= reached(index + 1)) {
      index++;
    }
    final part =
        (share - reached(index)) / (reached(index + 1) - reached(index));
    return values[index] + (values[index + 1] - values[index]) * part;
  }
}
