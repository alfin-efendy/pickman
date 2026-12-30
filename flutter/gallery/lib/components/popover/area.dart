import 'package:flutter/widgets.dart';

/// An area as wide as its parent, with a trigger in its middle and another control in its upper corner.
class Area extends StatelessWidget {
  const Area({
    super.key,
    required this.height,
    required this.trigger,
    this.corner,
  });

  final double height;
  final Widget trigger;
  final Widget? corner;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    height: height,
    child: Stack(
      children: [
        Center(child: trigger),
        if (corner case final corner?)
          Align(alignment: AlignmentDirectional.topStart, child: corner),
      ],
    ),
  );
}
