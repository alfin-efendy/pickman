// The gallery of Flutter: every page of every component, with switches for mode, accent and
// reduced motion. Ticket 11 fills it; today it is an empty program that builds.

import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

void main() {
  runApp(const PmGallery());
}

class PmGallery extends StatelessWidget {
  const PmGallery({super.key});

  @override
  Widget build(BuildContext context) {
    // A field of a token group is read at run time, so the widget below is not const.
    return Directionality(
      textDirection: TextDirection.ltr,
      child: ColoredBox(color: PmColors.light.background),
    );
  }
}
