import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';

import '../tokens/tokens.dart';

/// Two families that replace Inter and JetBrains Mono in every text style. The application loads
/// them itself. A family that comes from a package is called `packages/<package>/<family>`.
@immutable
class PmFonts {
  const PmFonts({this.sans, this.mono});

  final String? sans;
  final String? mono;

  @override
  bool operator ==(Object other) =>
      other is PmFonts && other.sans == sans && other.mono == mono;

  @override
  int get hashCode => Object.hash(sans, mono);
}

/// The text group with these fonts, for each text scale that a widget reads.
class TextInForce {
  TextInForce(PmFonts fonts)
    : _sans = _families(PmText.base.familySans, fonts.sans),
      _mono = _families(PmText.base.familyMono, fonts.mono);

  final List<String> _sans;
  final List<String> _mono;

  TextScaler? _scaler;
  late PmText _text;

  /// The fonts of the kit lie in its package, and Flutter finds them there under a longer name.
  static List<String> _families(List<String> tokens, String? own) => [
    own ?? 'packages/pickman/${tokens.first}',
    ...tokens.skip(1),
  ];

  /// `Text` enlarges the size and the line of a style and leaves its tracking as it is, so the
  /// tracking is enlarged here. The last scale is kept: nearly every widget reads the same one.
  PmText at(TextScaler scaler) {
    if (scaler != _scaler) {
      _scaler = scaler;
      _text = _at(scaler);
    }
    return _text;
  }

  PmText _at(TextScaler scaler) {
    const base = PmText.base;
    double enlarged(double tracking, double size) =>
        tracking * scaler.scale(size) / size;
    return PmText(
      familySans: _sans,
      familyMono: _mono,
      displayFamily: _sans,
      displaySize: base.displaySize,
      displayLine: base.displayLine,
      displayWeight: base.displayWeight,
      displayTracking: enlarged(base.displayTracking, base.displaySize),
      titleFamily: _sans,
      titleSize: base.titleSize,
      titleLine: base.titleLine,
      titleWeight: base.titleWeight,
      titleTracking: enlarged(base.titleTracking, base.titleSize),
      headingFamily: _sans,
      headingSize: base.headingSize,
      headingLine: base.headingLine,
      headingWeight: base.headingWeight,
      headingTracking: enlarged(base.headingTracking, base.headingSize),
      subheadingFamily: _sans,
      subheadingSize: base.subheadingSize,
      subheadingLine: base.subheadingLine,
      subheadingWeight: base.subheadingWeight,
      subheadingTracking: enlarged(
        base.subheadingTracking,
        base.subheadingSize,
      ),
      bodyFamily: _sans,
      bodySize: base.bodySize,
      bodyLine: base.bodyLine,
      bodyWeight: base.bodyWeight,
      bodyTracking: enlarged(base.bodyTracking, base.bodySize),
      labelFamily: _sans,
      labelSize: base.labelSize,
      labelLine: base.labelLine,
      labelWeight: base.labelWeight,
      labelTracking: enlarged(base.labelTracking, base.labelSize),
      captionFamily: _sans,
      captionSize: base.captionSize,
      captionLine: base.captionLine,
      captionWeight: base.captionWeight,
      captionTracking: enlarged(base.captionTracking, base.captionSize),
      captionStrongFamily: _sans,
      captionStrongSize: base.captionStrongSize,
      captionStrongLine: base.captionStrongLine,
      captionStrongWeight: base.captionStrongWeight,
      captionStrongTracking: enlarged(
        base.captionStrongTracking,
        base.captionStrongSize,
      ),
      microFamily: _sans,
      microSize: base.microSize,
      microLine: base.microLine,
      microWeight: base.microWeight,
      microTracking: enlarged(base.microTracking, base.microSize),
      codeFamily: _mono,
      codeSize: base.codeSize,
      codeLine: base.codeLine,
      codeWeight: base.codeWeight,
      codeTracking: enlarged(base.codeTracking, base.codeSize),
    );
  }
}
