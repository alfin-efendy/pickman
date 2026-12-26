import 'package:flutter/painting.dart';

import '../tokens/tokens.dart';

/// The ten text styles, ready for a `Text`: `PmTheme.of(context).text.body`. They have no colour, so
/// a text takes the one around it. `Text` enlarges them by the size that the user has set.
extension PmTextStyles on PmText {
  TextStyle get display => _style(
    displayFamily,
    displaySize,
    displayLine,
    displayWeight,
    displayTracking,
  );
  TextStyle get title =>
      _style(titleFamily, titleSize, titleLine, titleWeight, titleTracking);
  TextStyle get heading => _style(
    headingFamily,
    headingSize,
    headingLine,
    headingWeight,
    headingTracking,
  );
  TextStyle get subheading => _style(
    subheadingFamily,
    subheadingSize,
    subheadingLine,
    subheadingWeight,
    subheadingTracking,
  );
  TextStyle get body =>
      _style(bodyFamily, bodySize, bodyLine, bodyWeight, bodyTracking);
  TextStyle get label =>
      _style(labelFamily, labelSize, labelLine, labelWeight, labelTracking);
  TextStyle get caption => _style(
    captionFamily,
    captionSize,
    captionLine,
    captionWeight,
    captionTracking,
  );
  TextStyle get captionStrong => _style(
    captionStrongFamily,
    captionStrongSize,
    captionStrongLine,
    captionStrongWeight,
    captionStrongTracking,
  );
  TextStyle get micro =>
      _style(microFamily, microSize, microLine, microWeight, microTracking);
  TextStyle get code =>
      _style(codeFamily, codeSize, codeLine, codeWeight, codeTracking);
}

TextStyle _style(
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
