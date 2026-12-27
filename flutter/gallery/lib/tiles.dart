import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

/// Tiles of one width beside each other, as many as there is room for.
class Tiles extends StatelessWidget {
  const Tiles({super.key, required this.children, this.least = 104});

  final List<Widget> children;

  /// The least width of a tile. It grows with the text, because a tile holds a name.
  final double least;

  @override
  Widget build(BuildContext context) {
    final gap = PmTheme.of(context).space.s12;
    final least = MediaQuery.textScalerOf(context).scale(this.least);
    return LayoutBuilder(
      builder: (context, constraints) {
        final room = constraints.maxWidth;
        final many = ((room + gap) / (least + gap)).floor().clamp(1, 100);
        final width = ((room + gap) / many - gap).floorToDouble();
        return Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (final child in children) SizedBox(width: width, child: child),
          ],
        );
      },
    );
  }
}

/// What a tile shows, with its name below and what stands behind that name.
class Named extends StatelessWidget {
  const Named(this.name, {super.key, required this.child, this.value});

  final String name;
  final String? value;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:space, :text) = PmTheme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: space.s2,
      children: [
        Padding(
          padding: EdgeInsets.only(bottom: space.s4),
          child: child,
        ),
        Text(name, style: text.caption),
        if (value case final value?) Quiet(value),
      ],
    );
  }
}

/// A caption that stands back behind the names.
class Quiet extends StatelessWidget {
  const Quiet(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    return Text(
      text,
      style: theme.text.caption.copyWith(color: theme.colors.mutedForeground),
    );
  }
}

/// A number of the tokens, without a point where it needs none.
String number(double value) =>
    value == value.roundToDouble() ? '${value.round()}' : '$value';
