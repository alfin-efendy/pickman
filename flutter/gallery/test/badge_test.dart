// What needs the fonts of the kit, which the tests in flutter/pickman do without.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

void main() {
  testWidgets('a Badge keeps its width while only its digits change', (
    tester,
  ) async {
    Future<double> width(String label) async {
      await tester.pumpWidget(
        PmTheme(
          child: Directionality(
            textDirection: TextDirection.ltr,
            child: Center(child: PmBadge(label: label)),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return tester.getSize(find.byType(PmBadge)).width;
    }

    final narrow = await width('111 left');
    expect(await width('888 left'), narrow);
    // The letters keep their own widths.
    expect(await width('888 mmmm'), greaterThan(narrow));
  });
}
