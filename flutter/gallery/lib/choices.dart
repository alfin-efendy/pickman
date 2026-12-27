import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

/// The six accents of the sample settings screen, by the names of the command line. The colours stand
/// in the spec, under S1: they are what an application gives to the kit, not values of the kit.
enum GalleryAccent {
  blackAndWhite('black-and-white', 'Black and white', null),
  sky('sky', 'Sky', PmPrimary(Color(0xFF0285F7))),
  violet('violet', 'Violet', PmPrimary(Color(0xFF7C4DFF))),
  green('green', 'Green', PmPrimary(Color(0xFF00BE6A))),
  amber('amber', 'Amber', PmPrimary(Color(0xFFF9A300))),
  red('red', 'Red', PmPrimary(Color(0xFFEE343B)));

  const GalleryAccent(this.id, this.title, this.primary);

  final String id;
  final String title;

  /// Null is the pair of the kit itself.
  final PmPrimary? primary;
}

/// What the three switches say.
@immutable
class Choices {
  const Choices({
    this.mode = PmMode.system,
    this.accent = GalleryAccent.blackAndWhite,
    this.motion = PmMotionSetting.system,
  });

  /// From the names of the command line. `bun run gallery` refuses a name that does not exist, so one
  /// that gets here is an empty one and stands for the value at rest.
  factory Choices.named({
    required String mode,
    required String accent,
    required String motion,
  }) => Choices(
    mode: PmMode.values.asNameMap()[mode] ?? PmMode.system,
    accent: GalleryAccent.values.firstWhere(
      (value) => value.id == accent,
      orElse: () => GalleryAccent.blackAndWhite,
    ),
    motion:
        PmMotionSetting.values.asNameMap()[motion] ?? PmMotionSetting.system,
  );

  final PmMode mode;
  final GalleryAccent accent;
  final PmMotionSetting motion;

  Choices copyWith({
    PmMode? mode,
    GalleryAccent? accent,
    PmMotionSetting? motion,
  }) => Choices(
    mode: mode ?? this.mode,
    accent: accent ?? this.accent,
    motion: motion ?? this.motion,
  );
}
