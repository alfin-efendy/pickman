// The gallery shows what stands inside the kit, which pickman.dart does not export.
// ignore_for_file: implementation_imports
import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/shadow.dart';

import '../pages.dart';
import '../tiles.dart';

/// All tokens but the springs and the curves, which move on a page of their own, and all icons.
/// Every token stands under the name it has in Dart. What is longer than a phone is pictured in a
/// longer window.
final tokensPage = GalleryPage('tokens', [
  GalleryExample(
    'colors',
    (_) => const _Colors(),
    window: const Size(390, 1720),
  ),
  GalleryExample('text', (_) => const _Text()),
  GalleryExample('signs', (_) => const _Signs()),
  GalleryExample('sizes', (_) => const _Sizes(), window: const Size(390, 920)),
  GalleryExample('shadows', (_) => const _Shadows()),
  GalleryExample('icons', (_) => const _Icons()),
]);

/// How a colour is shown: as what it is used for.
enum _Use { fill, line, text }

/// The eight colours of a family stand in two rows of four, or in twos on a phone.
const _family = 160.0;

class _Colors extends StatelessWidget {
  const _Colors();

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space) = PmTheme.of(context);
    final c = colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: space.s24,
      children: [
        Tiles(
          children: [
            _Swatch('background', c.background),
            _Swatch('card', c.card),
            _Swatch('foreground', c.foreground),
            _Swatch('mutedForeground', c.mutedForeground),
            _Swatch('border', c.border, use: _Use.line),
            _Swatch('borderStrong', c.borderStrong, use: _Use.line),
            _Swatch('outline', c.outline, use: _Use.line),
            _Swatch('ring', c.ring, use: _Use.line),
            _Swatch('hover', c.hover),
            _Swatch('pressed', c.pressed),
            _Swatch('selection', c.selection),
            _Swatch('scrim', c.scrim),
          ],
        ),
        Tiles(
          least: _family,
          children: [
            _Swatch('primaryFill', c.primaryFill),
            _Swatch(
              'primaryOn',
              c.primaryOn,
              use: _Use.text,
              on: c.primaryFill,
            ),
            _Swatch('primaryHover', c.primaryHover),
            _Swatch('primaryPressed', c.primaryPressed),
            _Swatch('primaryText', c.primaryText, use: _Use.text),
            _Swatch('primaryOutline', c.primaryOutline, use: _Use.line),
            _Swatch('primaryTint', c.primaryTint),
            _Swatch('primaryTintHover', c.primaryTintHover),
          ],
        ),
        Tiles(
          least: _family,
          children: [
            _Swatch('destructiveFill', c.destructiveFill),
            _Swatch(
              'destructiveOn',
              c.destructiveOn,
              use: _Use.text,
              on: c.destructiveFill,
            ),
            _Swatch('destructiveHover', c.destructiveHover),
            _Swatch('destructivePressed', c.destructivePressed),
            _Swatch('destructiveText', c.destructiveText, use: _Use.text),
            _Swatch('destructiveOutline', c.destructiveOutline, use: _Use.line),
            _Swatch('destructiveTint', c.destructiveTint),
            _Swatch('destructiveTintHover', c.destructiveTintHover),
          ],
        ),
        Tiles(
          least: _family,
          children: [
            _Swatch('successFill', c.successFill),
            _Swatch(
              'successOn',
              c.successOn,
              use: _Use.text,
              on: c.successFill,
            ),
            _Swatch('successHover', c.successHover),
            _Swatch('successPressed', c.successPressed),
            _Swatch('successText', c.successText, use: _Use.text),
            _Swatch('successOutline', c.successOutline, use: _Use.line),
            _Swatch('successTint', c.successTint),
            _Swatch('successTintHover', c.successTintHover),
          ],
        ),
        Tiles(
          least: _family,
          children: [
            _Swatch('warningFill', c.warningFill),
            _Swatch(
              'warningOn',
              c.warningOn,
              use: _Use.text,
              on: c.warningFill,
            ),
            _Swatch('warningHover', c.warningHover),
            _Swatch('warningPressed', c.warningPressed),
            _Swatch('warningText', c.warningText, use: _Use.text),
            _Swatch('warningOutline', c.warningOutline, use: _Use.line),
            _Swatch('warningTint', c.warningTint),
            _Swatch('warningTintHover', c.warningTintHover),
          ],
        ),
      ],
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch(this.name, this.color, {this.use = _Use.fill, this.on});

  final String name;
  final Color color;
  final _Use use;

  /// What a text stands on. Without it, that is the page.
  final Color? on;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(colors: theme, :radius, :text) = PmTheme.of(context);
    return Named(
      name,
      child: Container(
        key: ValueKey('swatch-$name'),
        constraints: BoxConstraints(minHeight: PmControl.base.touchMd),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: use == _Use.fill ? color : on,
          borderRadius: BorderRadius.circular(radius.row),
          border: Border.all(
            color: use == _Use.line ? color : theme.border,
            width: name == 'ring' ? 2 : 1,
          ),
        ),
        child: use == _Use.text
            ? ExcludeSemantics(
                child: Text('Aa', style: text.label.copyWith(color: color)),
              )
            : null,
      ),
    );
  }
}

/// Each text style with its sample and its numbers.
Map<String, (String, TextStyle, String)> _styles(PmText text) {
  String numbers(double size, double line, int weight, [double tracking = 0]) =>
      [
        '${number(size)} on ${number(line)}',
        'weight $weight',
        if (tracking != 0) 'tracking $tracking',
      ].join(', ');
  // The numbers of the tokens themselves: those of the theme carry the text scale.
  const base = PmText.base;
  return {
    'display': (
      '1,284 sessions',
      text.display,
      numbers(
        base.displaySize,
        base.displayLine,
        base.displayWeight,
        base.displayTracking,
      ),
    ),
    'title': (
      'Settings',
      text.title,
      numbers(
        base.titleSize,
        base.titleLine,
        base.titleWeight,
        base.titleTracking,
      ),
    ),
    'heading': (
      'Delete 1,284 sessions?',
      text.heading,
      numbers(
        base.headingSize,
        base.headingLine,
        base.headingWeight,
        base.headingTracking,
      ),
    ),
    'subheading': (
      'Allowed without asking',
      text.subheading,
      numbers(
        base.subheadingSize,
        base.subheadingLine,
        base.subheadingWeight,
        base.subheadingTracking,
      ),
    ),
    'body': (
      'Every edit can be undone from the session.',
      text.body,
      numbers(base.bodySize, base.bodyLine, base.bodyWeight, base.bodyTracking),
    ),
    'label': (
      'Add command',
      text.label,
      numbers(
        base.labelSize,
        base.labelLine,
        base.labelWeight,
        base.labelTracking,
      ),
    ),
    'caption': (
      'Shown to the agent and in shared sessions.',
      text.caption,
      numbers(
        base.captionSize,
        base.captionLine,
        base.captionWeight,
        base.captionTracking,
      ),
    ),
    'captionStrong': (
      'This project',
      text.captionStrong,
      numbers(
        base.captionStrongSize,
        base.captionStrongLine,
        base.captionStrongWeight,
        base.captionStrongTracking,
      ),
    ),
    'micro': (
      'Everywhere',
      text.micro,
      numbers(
        base.microSize,
        base.microLine,
        base.microWeight,
        base.microTracking,
      ),
    ),
    'code': (
      'cargo test --workspace --all-features',
      text.code,
      numbers(base.codeSize, base.codeLine, base.codeWeight, base.codeTracking),
    ),
  };
}

// The test of the gallery reads it, to ask for each style on the page.
// ignore: unused-code
/// The ten text styles, in the order of the page.
final List<String> textStyleNames = [..._styles(PmText.base).keys];

class _Text extends StatelessWidget {
  const _Text();

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:space, :text) = PmTheme.of(context);
    // A font of a package has the name of the package in front, which says nothing here.
    String families(List<String> names) =>
        names.map((name) => name.split('/').last).join(', ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: space.s16,
      children: [
        for (final MapEntry(key: name, value: (sample, style, numbers))
            in _styles(text).entries)
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: space.s2,
            children: [
              Text(sample, key: ValueKey('style-$name'), style: style),
              Quiet('$name: $numbers'),
            ],
          ),
        for (final (name, family) in [
          ('familySans', text.familySans),
          ('familyMono', text.familyMono),
        ])
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: space.s2,
            children: [
              Text(name, style: text.label),
              Quiet(families(family)),
            ],
          ),
      ],
    );
  }
}

/// The signs that neither font would have by its letters and its punctuation.
class _Signs extends StatelessWidget {
  const _Signs();

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:space, :text) = PmTheme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: space.s16,
      children: [
        for (final (name, style) in [
          ('Inter', text.body),
          ('JetBrains Mono', text.code),
        ])
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: space.s2,
            children: [
              Text('− ™ № ← ↑ → ↓ ↔ ↕ ↖ ↗ ↘ ↙', style: style),
              Quiet(name),
            ],
          ),
      ],
    );
  }
}

class _Sizes extends StatelessWidget {
  const _Sizes();

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :radius, :motion) = PmTheme.of(context);
    const control = PmControl.base;
    Widget box({double? width, double? height, double corner = 0}) => Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(corner),
        border: Border.all(color: colors.borderStrong),
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: space.s24,
      children: [
        Tiles(
          least: 48,
          children: [
            for (final (name, value) in [
              ('s2', space.s2),
              ('s4', space.s4),
              ('s6', space.s6),
              ('s8', space.s8),
              ('s12', space.s12),
              ('s16', space.s16),
              ('s20', space.s20),
              ('s24', space.s24),
              ('s32', space.s32),
            ])
              Named(
                name,
                child: Container(
                  width: value,
                  height: space.s24,
                  color: colors.foreground,
                ),
              ),
          ],
        ),
        Tiles(
          children: [
            for (final (name, value) in [
              ('mark', radius.mark),
              ('row', radius.row),
              ('panel', radius.panel),
              ('container', radius.container),
              ('full', radius.full),
            ])
              Named(
                name,
                value: number(value),
                child: box(height: control.pointerLg, corner: value),
              ),
          ],
        ),
        Tiles(
          children: [
            for (final (name, value) in [
              ('pointerSm', control.pointerSm),
              ('pointerMd', control.pointerMd),
              ('pointerLg', control.pointerLg),
              ('pointerRow', control.pointerRow),
              ('pointerTab', control.pointerTab),
              ('touchSm', control.touchSm),
              ('touchMd', control.touchMd),
              ('touchLg', control.touchLg),
              ('touchRow', control.touchRow),
              ('touchTab', control.touchTab),
            ])
              Named(
                name,
                value: number(value),
                child: box(height: value, corner: radius.full),
              ),
          ],
        ),
        Tiles(
          children: [
            Named(
              'disabled',
              value: 'opacity ${number(PmOpacity.base.disabled)}',
              child: Opacity(
                opacity: PmOpacity.base.disabled,
                child: Container(height: space.s24, color: colors.foreground),
              ),
            ),
            Named(
              'compact',
              value: 'below ${number(PmBreakpoint.base.compact)}',
              child: SizedBox(height: space.s24),
            ),
            for (final (name, value) in [
              ('durationD120', motion.durationD120),
              ('durationD160', motion.durationD160),
              ('durationD200', motion.durationD200),
              ('durationD300', motion.durationD300),
            ])
              Named(
                name,
                value: '${value.inMilliseconds} ms',
                child: FractionallySizedBox(
                  // As long as it lasts, beside the longest one.
                  widthFactor:
                      value.inMilliseconds / motion.durationD300.inMilliseconds,
                  child: Container(height: space.s24, color: colors.foreground),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _Shadows extends StatelessWidget {
  const _Shadows();

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :radius, :shadow) = PmTheme.of(context);
    return Padding(
      // Room for the larger one, which reaches far below its panel.
      padding: EdgeInsets.only(bottom: space.s32),
      child: Tiles(
        least: 208,
        children: [
          for (final (name, value) in [
            ('panel', shadow.panel),
            ('dialog', shadow.dialog),
          ])
            Container(
              constraints: BoxConstraints(minHeight: space.s32 * 3),
              padding: EdgeInsets.all(space.s16),
              decoration: BoxDecoration(
                color: colors.background,
                borderRadius: BorderRadius.circular(radius.panel),
                border: Border.all(color: colors.border),
                boxShadow: [boxShadow(value)],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name),
                  Quiet(
                    '0 ${number(value.offsetY)} ${number(value.blur)} ${number(value.spread)}, '
                    'black at ${(value.color.a * 100).round()}%',
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Icons extends StatelessWidget {
  const _Icons();

  @override
  Widget build(BuildContext context) => Tiles(
    least: 72,
    children: [
      for (final MapEntry(key: name, value: icon) in PmIcons.all.entries)
        Named(name, child: PmIcon(icon, size: PmTheme.of(context).space.s24)),
    ],
  );
}
