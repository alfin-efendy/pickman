/// `PmTheme` around the application, with `mode`, `primary`, `motion`, `words` and `fonts`.
library;

import 'package:flutter/widgets.dart';

import '../behavior/words.dart';
import '../tokens/tokens.dart';
import 'fonts.dart';
import 'icon.dart' show iconScaleAt;
import 'press_reach.dart';
import 'primary.dart';
import 'report.dart';

export 'fonts.dart' show PmFonts;
export 'icon.dart' hide iconScaleAt;
export 'primary.dart' show PmPrimary;
export 'text_styles.dart' show PmTextStyles;

/// Light, dark, or what the platform says.
enum PmMode { system, light, dark }

/// Motion as the platform says, or reduced in any case.
enum PmMotionSetting { system, reduced }

/// Gives everything below it the colours, sizes, fonts and words of the kit, and changes them while
/// the application runs. It stands above the `Navigator`, that is around the `WidgetsApp`, so that it
/// reaches every route and every overlay.
///
/// ```dart
/// PmTheme(
///   mode: PmMode.dark,
///   primary: const PmPrimary(Color(0xFF0285F7)),
///   child: WidgetsApp(…),
/// )
/// ```
class PmTheme extends StatefulWidget {
  const PmTheme({
    super.key,
    this.mode = PmMode.system,
    this.primary,
    this.motion = PmMotionSetting.system,
    this.words = PmWords.english,
    this.fonts = const PmFonts(),
    required this.child,
  });

  final PmMode mode;

  /// The accent. Without one, the kit has its own pair: near-black in light, near-white in dark.
  final PmPrimary? primary;

  /// `system` follows both settings of the platform, "reduce motion" and "disable animations".
  final PmMotionSetting motion;

  final PmWords words;
  final PmFonts fonts;
  final Widget child;

  /// The theme in force at [context]. Whoever calls it is built again when any of it changes.
  static PmThemeData of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<_Scope>();
    if (scope == null) {
      throw FlutterError.fromParts([
        ErrorSummary('There is no PmTheme above this widget.'),
        ErrorHint(
          'Put one PmTheme around the application, above its WidgetsApp.',
        ),
        context.describeElement('The widget that asked for it was'),
      ]);
    }
    // The settings of the user are read here, where the widget draws, and not where the theme stands.
    final reduced =
        scope.motion == PmMotionSetting.reduced ||
        (MediaQuery.maybeDisableAnimationsOf(context) ?? false) ||
        (MediaQuery.maybeReduceMotionOf(context) ?? false);
    final scaler =
        MediaQuery.maybeTextScalerOf(context) ?? TextScaler.noScaling;
    return PmThemeData._(
      mode: scope.mode,
      colors: scope.colors,
      text: scope.text.at(scaler),
      words: scope.words,
      reduced: reduced,
      iconScale: iconScaleAt(scaler),
    );
  }

  @override
  State<PmTheme> createState() => _PmThemeState();
}

/// What `PmTheme.of(context)` gives: the values, group by group, and what is in force.
class PmThemeData {
  const PmThemeData._({
    required this.mode,
    required this.colors,
    required this.text,
    required this.words,
    required this.reduced,
    required this.iconScale,
  });

  /// Light or dark, with `system` resolved.
  final Brightness mode;

  final PmColors colors;

  /// The text styles, with the fonts of the theme. `text.body` is one that a `Text` takes.
  final PmText text;

  PmSpace get space => PmSpace.base;
  PmRadius get radius => PmRadius.base;
  PmShadow get shadow => PmShadow.base;
  PmMotion get motion => PmMotion.base;

  /// Whether motion is reduced, because the application or the user wants it.
  final bool reduced;

  final PmWords words;

  /// How much larger icons and Spinners are, because of the text size that the user has set.
  final double iconScale;
}

class _PmThemeState extends State<PmTheme> {
  /// The last accent that could be used.
  PmPrimary? _primary;

  // Both stay the same objects until the accent changes: a fading colour tells by them whether the
  // theme has changed.
  PmColors _light = PmColors.light;
  PmColors _dark = PmColors.dark;

  late TextInForce _text = TextInForce(widget.fonts);

  @override
  void initState() {
    super.initState();
    _takePrimary();
  }

  @override
  void didUpdateWidget(PmTheme before) {
    super.didUpdateWidget(before);
    _takePrimary();
    if (widget.fonts != before.fonts) _text = TextInForce(widget.fonts);
  }

  void _takePrimary() {
    final primary = widget.primary;
    if (primary == _primary) return;
    if (primary == null) {
      _light = PmColors.light;
      _dark = PmColors.dark;
    } else {
      if (transparentIn(primary) case final color?) {
        return report(
          'PmTheme.primary',
          '${written(color)} has transparency, which an accent cannot have. '
              'The last valid accent stays.',
        );
      }
      _light = withPrimary(PmColors.light, primary.light, Brightness.light);
      _dark = withPrimary(PmColors.dark, primary.dark, Brightness.dark);
    }
    _primary = primary;
  }

  @override
  Widget build(BuildContext context) {
    final mode = switch (widget.mode) {
      PmMode.light => Brightness.light,
      PmMode.dark => Brightness.dark,
      PmMode.system =>
        MediaQuery.maybePlatformBrightnessOf(context) ?? Brightness.light,
    };
    return _Scope(
      mode: mode,
      colors: mode == Brightness.light ? _light : _dark,
      text: _text,
      motion: widget.motion,
      words: widget.words,
      // So that no row and no card cuts off the press area of a control.
      child: PressReach(child: widget.child),
    );
  }
}

/// An [InheritedTheme], so that a theme below the Navigator can be taken along to a route.
class _Scope extends InheritedTheme {
  const _Scope({
    required this.mode,
    required this.colors,
    required this.text,
    required this.motion,
    required this.words,
    required super.child,
  });

  final Brightness mode;
  final PmColors colors;
  final TextInForce text;
  final PmMotionSetting motion;
  final PmWords words;

  @override
  bool updateShouldNotify(_Scope before) =>
      mode != before.mode ||
      colors != before.colors ||
      text != before.text ||
      motion != before.motion ||
      words != before.words;

  @override
  Widget wrap(BuildContext context, Widget child) => _Scope(
    mode: mode,
    colors: colors,
    text: text,
    motion: motion,
    words: words,
    child: child,
  );
}
