import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/shadow.dart';

void main() {
  test(
    'a shadow is as soft as CSS draws it: its deviation is half of the blur',
    () {
      final shadow = boxShadow(PmShadow.base.panel);
      expect(shadow.blurSigma, closeTo(12, 0.001));
      expect(
        (shadow.color, shadow.offset, shadow.spreadRadius),
        (const Color(0x29000000), const Offset(0, 8), -8.0),
      );
    },
  );
}
