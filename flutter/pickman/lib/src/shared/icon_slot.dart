import 'package:flutter/widgets.dart';

/// An icon of the kit or of the application, which fills a square of [size]. That size has grown with
/// the text already.
class IconSlot extends StatelessWidget {
  const IconSlot(this.icon, {super.key, required this.size});

  final Widget icon;
  final double size;

  @override
  Widget build(BuildContext context) => IconTheme.merge(
    data: IconThemeData(size: size),
    child: SizedBox.square(
      dimension: size,
      child: FittedBox(child: icon),
    ),
  );
}
