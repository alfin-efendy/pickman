// What the cases of design/components/separator.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

final separator = find.byType(PmSeparator);

void main() {
  group('horizontal', () {
    testWidgets('fills the width of its parent', (tester) async {
      await tester.pumpWidget(
        app(SizedBox(width: 300, child: Column(children: [PmSeparator()]))),
      );
      final rect = tester.getRect(separator);
      expect(rect.width, closeTo(300, 0.5));
      expect(rect.height, closeTo(1, 0.5));
    });
  });

  group('vertical', () {
    testWidgets('is as high as the row around it', (tester) async {
      await tester.pumpWidget(
        app(
          IntrinsicHeight(
            child: Row(
              children: [
                const SizedBox(width: 50, height: 80),
                PmSeparator(orientation: PmSeparatorOrientation.vertical),
                const SizedBox(width: 50, height: 80),
              ],
            ),
          ),
        ),
      );
      final rect = tester.getRect(separator);
      expect(rect.width, closeTo(1, 0.5));
      expect(rect.height, closeTo(80, 0.5));
    });
  });

  group('fills width', () {
    testWidgets('a horizontal Separator fills the width of its parent', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(SizedBox(width: 200, child: Column(children: [PmSeparator()]))),
      );
      final rect = tester.getRect(separator);
      expect(rect.width, closeTo(200, 0.5));
    });
  });
}
