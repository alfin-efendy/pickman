import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

void main() {
  test('there is one constant for each of the 14 icons, on a grid of 16 with lines of 1.5', () {
    expect(PmIcons.all, hasLength(14));
    expect(PmIcons.all['eye'], same(PmIcons.eye));
    expect((PmIcons.grid, PmIcons.line), (16.0, 1.5));
  });

  test('the chevron points down, in one line of three points', () {
    expect(PmIcons.chevron.lines, const [
      [Offset(4, 6), Offset(8, 10), Offset(12, 6)],
    ]);
  });
}
