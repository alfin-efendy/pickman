import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

const red = Color(0xFFEE343B);

Widget _around(Widget child, {TextStyle style = const TextStyle()}) => PmTheme(
  mode: PmMode.dark,
  child: Center(
    child: DefaultTextStyle(style: style, child: child),
  ),
);

void main() {
  testWidgets(
    'an icon has the colour of the text around it, lines of 1.5 and a side of 16',
    (tester) async {
      await tester.pumpWidget(
        _around(const PmIcon(PmIcons.eye), style: const TextStyle(color: red)),
      );
      final icon = find.byType(PmIcon);
      expect(tester.getSize(icon), const Size.square(16));
      expect(
        icon,
        paints..path(
          color: red,
          strokeWidth: 1.5,
          style: PaintingStyle.stroke,
          includes: const [Offset(8, 8)],
        ),
      );
      // Lines that cross would be darker where they meet, once the colour is see-through.
      expect(icon, paintsExactlyCountTimes(#drawPath, 1));
    },
  );

  testWidgets('an icon of another size has lines that grow with it', (
    tester,
  ) async {
    await tester.pumpWidget(_around(const PmIcon(PmIcons.check, size: 24)));
    expect(tester.getSize(find.byType(PmIcon)), const Size.square(24));
    expect(find.byType(PmIcon), paints..path(strokeWidth: 2.25));
  });

  testWidgets(
    'an icon and its lines are twice as large at a text size of 200%',
    (tester) async {
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(2)),
          child: _around(const PmIcon(PmIcons.check)),
        ),
      );
      expect(tester.getSize(find.byType(PmIcon)), const Size.square(32));
      expect(find.byType(PmIcon), paints..path(strokeWidth: 3));
    },
  );

  testWidgets(
    'where the text has no colour, an icon has the foreground of the theme',
    (tester) async {
      await tester.pumpWidget(_around(const PmIcon(PmIcons.check)));
      expect(
        find.byType(PmIcon),
        paints..path(color: PmColors.dark.foreground),
      );
    },
  );
}
