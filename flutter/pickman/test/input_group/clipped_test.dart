// Where an Input Group must cut its row short, the press area ends at the same edge.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'input_group_test.dart' show hasFocus, inputGroup, limit, show, small;

void main() {
  for (final direction in TextDirection.values) {
    testWidgets(
      'no press in a corner cut off by the frame, ${direction.name}',
      (tester) async {
        final told = <String>[];
        final mirrored = direction == TextDirection.rtl;
        await tester.pumpWidget(
          show(
            PmInputGroup(
              input: limit,
              endButtons: [
                for (final name in ['One', 'Two', 'Three'])
                  small(name, onPress: () => told.add(name)),
              ],
            ),
            width: 60,
            direction: direction,
          ),
        );
        final frame = tester.getRect(inputGroup);
        final corner = mirrored ? frame.topLeft : frame.topRight;
        final edge = mirrored ? frame.centerLeft : frame.centerRight;
        final inside = Offset(mirrored ? 1 : -1, 0);
        final visible = edge + inside;
        for (final outside in [
          corner + inside + const Offset(0, 6),
          corner + inside * 3 + const Offset(0, 1),
          edge - inside * 3,
        ]) {
          await tester.tapAt(outside);
          await tester.pump();
          expect(told, isEmpty, reason: 'tap at $outside');
          expect(hasFocus(tester), isFalse);
          final finger = await tester.startGesture(visible);
          await finger.moveTo(outside);
          await finger.up();
          await tester.pump();
          expect(told, isEmpty, reason: 'release at $outside');
        }
        await tester.tapAt(visible);
        expect(told, ['One']);
      },
    );
  }
}
