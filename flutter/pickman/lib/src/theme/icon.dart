import 'package:flutter/widgets.dart';

import '../tokens/icons.dart';
import 'theme.dart';

/// An icon of the kit, as in `PmIcon(PmIcons.eye)`, in the colour of the text around it. It says
/// nothing to a screen reader: the control or the text beside it does.
class PmIcon extends StatelessWidget {
  const PmIcon(this.icon, {super.key, this.size = PmIcons.grid});

  final PmIconData icon;

  /// Its width and its height. The lines grow with them.
  final double size;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(size),
    painter: _IconPainter(
      icon,
      DefaultTextStyle.of(context).style.color ??
          PmTheme.of(context).colors.foreground,
    ),
  );
}

class _IconPainter extends CustomPainter {
  const _IconPainter(this.icon, this.color);

  final PmIconData icon;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / PmIcons.grid;
    // One path for all lines, so that a see-through colour is not darker where two of them meet.
    final path = Path();
    for (final line in icon.lines) {
      path.addPolygon([for (final point in line) point * scale], false);
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = PmIcons.line * scale
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_IconPainter before) =>
      icon != before.icon || color != before.color;
}
