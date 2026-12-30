import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

/// Shuts the controls in it from outside, at once and also between two of their builds. While [isShut] says
/// so, a `Pressable` is as one that is disabled: it takes no press, no key and no focus, and a press that is
/// on its way is lost.
///
/// An Input Group shuts its Buttons with it when its Input is disabled, of which they hear only after the
/// frame. To draw them as disabled is up to the `FieldScope` that they get then.
class PressGate extends InheritedWidget {
  const PressGate({
    super.key,
    required ValueListenable<bool> this.isShut,
    required super.child,
  });

  /// Lets everything through, whatever stands around it.
  const PressGate.none({super.key, required super.child}) : isShut = null;

  /// It may change while other widgets are built or laid out.
  final ValueListenable<bool>? isShut;

  /// What shuts the controls around [context], or null where nothing does.
  static ValueListenable<bool>? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PressGate>()?.isShut;

  @override
  bool updateShouldNotify(PressGate before) => isShut != before.isShut;
}
