import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import 'choices.dart';
import 'frame.dart';
import 'pages.dart';

/// The gallery, opened at a page by its name or at the list of all pages, with its three switches set
/// by the names of the command line. An empty name is none.
class PmGallery extends StatelessWidget {
  const PmGallery({
    super.key,
    this.page = '',
    this.mode = '',
    this.accent = '',
    this.motion = '',
  });

  final String page;
  final String mode;
  final String accent;
  final String motion;

  bool get _isPage => galleryPages.any((one) => one.name == page);

  Route<void> _route(RouteSettings settings) => PageRouteBuilder<void>(
    settings: settings,
    // Pages change at once: the design names no motion between them.
    transitionDuration: Duration.zero,
    reverseTransitionDuration: Duration.zero,
    pageBuilder: (context, _, _) {
      for (final page in galleryPages) {
        if (settings.name == '/${page.name}') return PageFrame(page);
      }
      return PageList(missing: _isPage ? '' : page);
    },
  );

  @override
  Widget build(BuildContext context) => GalleryApp(
    choices: Choices.named(mode: mode, accent: accent, motion: motion),
    // Behind a page that is opened by name stands the list, so that "back" leads there.
    initialRoute: _isPage ? '/$page' : '/',
    onGenerateRoute: _route,
  );
}

/// The application around whatever is shown of the gallery. It keeps what the switches say and gives
/// it to the theme.
class GalleryApp extends StatefulWidget {
  const GalleryApp({
    super.key,
    required this.choices,
    this.initialRoute = '/',
    required this.onGenerateRoute,
  });

  /// What the switches say at the start.
  final Choices choices;

  final String initialRoute;
  final RouteFactory onGenerateRoute;

  @override
  State<GalleryApp> createState() => _GalleryAppState();
}

class _GalleryAppState extends State<GalleryApp> {
  late Choices _choices = widget.choices;

  @override
  Widget build(BuildContext context) => GalleryChoices(
    choices: _choices,
    change: (choices) => setState(() => _choices = choices),
    child: PmTheme(
      mode: _choices.mode,
      primary: _choices.accent.primary,
      motion: _choices.motion,
      child: Builder(
        builder: (context) {
          final theme = PmTheme.of(context);
          return WidgetsApp(
            title: 'pickman gallery',
            color: theme.colors.background,
            textStyle: theme.text.body.copyWith(color: theme.colors.foreground),
            debugShowCheckedModeBanner: false,
            initialRoute: widget.initialRoute,
            onGenerateRoute: widget.onGenerateRoute,
            builder: (context, child) => AnnotatedRegion(
              value: _systemBars(theme),
              child: ColoredBox(color: theme.colors.background, child: child),
            ),
          );
        },
      ),
    ),
  );
}

/// Dark icons on a light page and light ones on a dark page, whatever the phone itself is set to.
SystemUiOverlayStyle _systemBars(PmThemeData theme) =>
    (theme.mode == Brightness.light
            ? SystemUiOverlayStyle.dark
            : SystemUiOverlayStyle.light)
        .copyWith(
          systemNavigationBarColor: theme.colors.background,
          systemNavigationBarIconBrightness: theme.mode == Brightness.light
              ? Brightness.dark
              : Brightness.light,
        );

/// What the switches say, for the switches and for a page that sets the same three itself.
class GalleryChoices extends InheritedWidget {
  const GalleryChoices({
    super.key,
    required this.choices,
    required this.change,
    required super.child,
  });

  final Choices choices;
  final ValueChanged<Choices> change;

  static GalleryChoices of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<GalleryChoices>()!;

  @override
  bool updateShouldNotify(GalleryChoices before) => choices != before.choices;
}
