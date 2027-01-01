import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import 'choices.dart';
import 'gallery.dart';
import 'live_page.dart';
import 'pages.dart';
import 'press.dart';

/// The list of all pages. [missing] is a name that was asked for and that no page has.
class PageList extends StatelessWidget {
  const PageList({super.key, this.missing = ''});

  final String missing;

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    return _Frame(
      title: 'pickman',
      children: [
        if (missing != '')
          Room(child: Text('There is no page called $missing.')),
        Room(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: theme.space.s8,
            children: [
              for (final page in galleryPages)
                Press(
                  wide: true,
                  onPress: () =>
                      Navigator.of(context).pushNamed('/${page.name}'),
                  child: Align(
                    alignment: AlignmentDirectional.centerStart,
                    heightFactor: 1,
                    child: Text(page.title),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// One page with all its examples, each under its name.
class PageFrame extends StatelessWidget {
  PageFrame(this.page) : super(key: ValueKey('page-${page.name}'));

  final GalleryPage page;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:space, :text) = PmTheme.of(context);
    final room = Room.of(context);
    return _Frame(
      title: page.title,
      back: true,
      children: [
        for (final example in page.examples)
          Column(
            key: ValueKey('example-${example.name}'),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: EdgeInsets.fromLTRB(
                  room,
                  room,
                  room,
                  space.s16 - room,
                ),
                child: Semantics(
                  headingLevel: 2,
                  child: Text(example.name, style: text.heading),
                ),
              ),
              LivePage(child: ExampleInRoom(example)),
            ],
          ),
      ],
    );
  }
}

/// One example as wide as its content, as in an application, with the room around it.
class ExampleInRoom extends StatelessWidget {
  const ExampleInRoom(this.example, {super.key});

  final GalleryExample example;

  @override
  Widget build(BuildContext context) => Align(
    alignment: AlignmentDirectional.centerStart,
    heightFactor: 1,
    child: Room(child: Builder(builder: example.build)),
  );
}

/// [child] with room on each side in which a press still reaches it: the press area of a small
/// control may reach out of what is drawn. The gaps of a [PageColumn] are smaller by as much, so
/// nothing of the page stands elsewhere because of it.
class Room extends StatelessWidget {
  const Room({super.key, required this.child});

  final Widget child;

  /// Enough for the lowest control of the kit, which is 24 high.
  static double of(BuildContext context) => PmTheme.of(context).space.s12;

  @override
  Widget build(BuildContext context) =>
      Padding(padding: EdgeInsets.all(of(context)), child: child);
}

/// A column that scrolls, with the title and the three switches above what it holds.
class _Frame extends StatelessWidget {
  const _Frame({
    required this.title,
    required this.children,
    this.back = false,
  });

  final String title;
  final List<Widget> children;

  /// Whether a link leads back to the list.
  final bool back;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:space, :text) = PmTheme.of(context);
    return PageColumn([
      Room(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: space.s16,
          children: [
            if (back)
              Press(
                onPress: () => Navigator.of(context).maybePop(),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: space.s8,
                  children: const [
                    // The chevron of the kit points down.
                    RotatedBox(quarterTurns: 1, child: PmIcon(PmIcons.chevron)),
                    Flexible(child: Text('All pages')),
                  ],
                ),
              ),
            Semantics(headingLevel: 1, child: Text(title, style: text.title)),
            const _Switches(),
          ],
        ),
      ),
      ...children,
    ]);
  }
}

/// The column that a page stands in. It scrolls, and keeps clear of the edges of the window. It ends at the
/// keyboard on the screen, so a field that is tapped scrolls into sight. Each of its children has [Room] around it.
class PageColumn extends StatelessWidget {
  const PageColumn(this.children, {super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final space = PmTheme.of(context).space;
    final room = Room.of(context);
    final wide = MediaQuery.sizeOf(context).width >= PmBreakpoint.base.compact;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        primary: true,
        child: SafeArea(
          child: Center(
            child: ConstrainedBox(
              // One column of 720, as DESIGN.md has it for a page of settings.
              constraints: BoxConstraints(maxWidth: 720 + 2 * space.s32),
              child: Padding(
                padding: EdgeInsets.all((wide ? space.s32 : space.s16) - room),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: space.s32 - 2 * room,
                  children: children,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Mode, reduced motion and accent. They act on the whole gallery.
class _Switches extends StatelessWidget {
  const _Switches();

  @override
  Widget build(BuildContext context) {
    final space = PmTheme.of(context).space;
    final GalleryChoices(:choices, :change) = GalleryChoices.of(context);
    return Wrap(
      spacing: space.s32,
      runSpacing: space.s12,
      children: [
        _Switch(
          name: 'Mode',
          chosen: choices.mode,
          options: const {
            PmMode.system: Text('System'),
            PmMode.light: Text('Light'),
            PmMode.dark: Text('Dark'),
          },
          onChoose: (mode) => change(choices.copyWith(mode: mode)),
        ),
        _Switch(
          name: 'Reduced motion',
          chosen: choices.motion,
          options: const {
            PmMotionSetting.system: Text('System'),
            PmMotionSetting.reduced: Text('On'),
          },
          onChoose: (motion) => change(choices.copyWith(motion: motion)),
        ),
        _Switch(
          name: 'Accent',
          chosen: choices.accent,
          options: {
            for (final accent in GalleryAccent.values)
              accent: _AccentName(accent, chosen: accent == choices.accent),
          },
          onChoose: (accent) => change(choices.copyWith(accent: accent)),
        ),
      ],
    );
  }
}

class _Switch<T> extends StatelessWidget {
  _Switch({
    required this.name,
    required this.chosen,
    required this.options,
    required this.onChoose,
  }) : super(key: ValueKey('switch-$name'));

  final String name;
  final T chosen;
  final Map<T, Widget> options;
  final ValueChanged<T> onChoose;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :text) = PmTheme.of(context);
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: name,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(
            child: Text(
              name,
              style: text.caption.copyWith(color: colors.mutedForeground),
            ),
          ),
          Wrap(
            spacing: space.s8,
            runSpacing: space.s4,
            children: [
              for (final MapEntry(key: value, value: label) in options.entries)
                Press(
                  chosen: value == chosen,
                  onPress: () => onChoose(value),
                  child: label,
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The name of an accent beside its colour, or beside a check once it is chosen: the colour would not
/// show on itself.
class _AccentName extends StatelessWidget {
  const _AccentName(this.accent, {required this.chosen});

  final GalleryAccent accent;
  final bool chosen;

  @override
  Widget build(BuildContext context) {
    final PmThemeData(:colors, :space, :mode, :iconScale) = PmTheme.of(context);
    final dot = space.s12 * iconScale;
    final light = mode == Brightness.light;
    final own = (light ? PmColors.light : PmColors.dark).primaryFill;
    final primary = accent.primary;
    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: space.s8,
      children: [
        SizedBox.square(
          dimension: PmIcons.grid * iconScale,
          child: chosen
              ? const PmIcon(PmIcons.check)
              : Center(
                  child: Container(
                    width: dot,
                    height: dot,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: (light ? primary?.light : primary?.dark) ?? own,
                      border: Border.all(color: colors.borderStrong),
                    ),
                  ),
                ),
        ),
        Flexible(child: Text(accent.title)),
      ],
    );
  }
}
