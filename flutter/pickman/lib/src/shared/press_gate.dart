import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

/// What a group of controls says to the presses in it.
///
/// While [isShut] says so, a `Pressable` in it is as one that is disabled, at once and also between two of
/// its builds: it takes no press, no key and no focus, and a press that is on its way is lost. An Input Group
/// shuts its Buttons with it when its Input is disabled, of which they hear only after the frame. To draw
/// them as disabled is up to the `FieldScope` that they get then.
class PressGate extends InheritedWidget {
  const PressGate({
    super.key,
    required ValueListenable<bool> this.isShut,
    required this.isKnownByName,
    required super.child,
  });

  /// Lets everything through, whatever stands around it.
  const PressGate.none({super.key, required super.child})
    : isShut = null,
      isKnownByName = false;

  /// It may change while other widgets are built or laid out.
  final ValueListenable<bool>? isShut;

  /// Whether a control in it is another one as soon as it has another name, because nothing else tells it from
  /// the one that stood in its place. A press on the first one is then none on the second.
  final bool isKnownByName;

  /// The one around [context], or one that lets everything through.
  static PressGate of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PressGate>() ?? _none;

  static const _none = PressGate.none(child: SizedBox.shrink());

  @override
  bool updateShouldNotify(PressGate before) =>
      isShut != before.isShut || isKnownByName != before.isKnownByName;
}
