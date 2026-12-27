import 'package:flutter/painting.dart';

import '../tokens/tokens.dart';

/// The ten text styles, ready for a `Text`: `PmTheme.of(context).text.body`. They have no colour, so
/// a text takes the one around it. `Text` enlarges them by the size that the user has set.
extension PmTextStyles on PmText {
  TextStyle get display => textStyle(
    displayFamily,
    displaySize,
    displayLine,
    displayWeight,
    displayTracking,
  );
  TextStyle get title =>
      textStyle(titleFamily, titleSize, titleLine, titleWeight, titleTracking);
  TextStyle get heading => textStyle(
    headingFamily,
    headingSize,
    headingLine,
    headingWeight,
    headingTracking,
  );
  TextStyle get subheading => textStyle(
    subheadingFamily,
    subheadingSize,
    subheadingLine,
    subheadingWeight,
    subheadingTracking,
  );
  TextStyle get body =>
      textStyle(bodyFamily, bodySize, bodyLine, bodyWeight, bodyTracking);
  TextStyle get label =>
      textStyle(labelFamily, labelSize, labelLine, labelWeight, labelTracking);
  TextStyle get caption => textStyle(
    captionFamily,
    captionSize,
    captionLine,
    captionWeight,
    captionTracking,
  );
  TextStyle get captionStrong => textStyle(
    captionStrongFamily,
    captionStrongSize,
    captionStrongLine,
    captionStrongWeight,
    captionStrongTracking,
  );
  TextStyle get micro =>
      textStyle(microFamily, microSize, microLine, microWeight, microTracking);
  TextStyle get code =>
      textStyle(codeFamily, codeSize, codeLine, codeWeight, codeTracking);
}

/// A text style of the tokens as Flutter takes it.
TextStyle textStyle(
  List<String> family,
  double size,
  double line,
  int weight,
  double tracking,
) => TextStyle(
  fontFamily: family.first,
  fontFamilyFallback: family.sublist(1),
  fontSize: size,
  height: line / size,
  // As CSS does: what the line has more than the letters lies half above them and half below.
  leadingDistribution: TextLeadingDistribution.even,
  fontWeight: FontWeight(weight),
  letterSpacing: tracking * size,
);
