import 'package:flutter/painting.dart';

import '../theme/text_styles.dart';
import 'look.dart';

/// The text style of a contract as Flutter takes it. It has no colour.
extension LookTextStyle on LookText {
  TextStyle get style => textStyle(family, size, line, weight, tracking);
}
