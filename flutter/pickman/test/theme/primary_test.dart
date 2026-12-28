// The colours that follow the accent of an application, for tokens that the kit does not have today.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/primary.dart';

/// White everywhere, but for a selection as strong as a test wants it.
class _Tokens implements PmColors {
  const _Tokens(this.selection);

  @override
  final Color selection;

  @override
  Color noSuchMethod(Invocation invocation) => const Color(0xFFFFFFFF);
}

void main() {
  test('the selection is as strong as its token says', () {
    for (final alpha in [0x40, 0x66, 0x80]) {
      final tokens = _Tokens(const Color(0xFF171717).withAlpha(alpha));
      final colors = withPrimary(
        tokens,
        const Color(0xFF0285F7),
        Brightness.light,
      );
      expect(colors.selection, const Color(0xFF0285F7).withAlpha(alpha));
    }
  });
}
