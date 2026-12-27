import 'package:flutter/widgets.dart';

/// Marks a part of a component with its name in the contract, such as `Part('control', child: …)`.
/// A part that exists several times takes the value of its entry: `Part('row/large', child: …)`.
///
/// It changes nothing on the screen. The cases of a contract find the part by it, so it stands around
/// all that the part is: its `Semantics`, its focus and what is drawn of it.
class Part extends StatelessWidget {
  const Part(this.name, {super.key, required this.child});

  final String name;
  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}
