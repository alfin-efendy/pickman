import 'package:flutter/widgets.dart';

import '../theme/text_styles.dart';
import 'look.dart';

/// The text style of a contract as Flutter takes it. It has no colour.
extension LookTextStyle on LookText {
  TextStyle get style => textStyle(family, size, line, weight, tracking);

  /// How high a line is with the text size of the user.
  double lineAt(BuildContext context) =>
      MediaQuery.textScalerOf(context).scale(size) * line / size;
}
