import 'package:flutter/widgets.dart';

/// Another component in a fixture, under the name that `uses` in the contract gives it:
/// `Use('field', child: PmField(…))`. A case then finds the part `control` in there as
/// `field.control`.
///
/// It is an [InheritedTheme], so that a panel that is shown elsewhere and takes the theme along
/// still belongs to it.
class Use extends InheritedTheme {
  const Use(this.name, {super.key, required super.child});

  final String name;

  @override
  Widget wrap(BuildContext context, Widget child) => Use(name, child: child);

  @override
  bool updateShouldNotify(Use before) => name != before.name;
}
