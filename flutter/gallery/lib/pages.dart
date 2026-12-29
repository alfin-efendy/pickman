import 'package:flutter/widgets.dart';

import 'pages/components.dart';
import 'pages/motion.dart';
import 'pages/tokens.dart';

/// One example of a page. [build] draws it alone, without the frame of the gallery, as wide as its
/// content and at most as wide as its parent.
class GalleryExample {
  const GalleryExample(
    this.name,
    this.build, {
    this.moves = false,
    this.window,
    this.steps = const [],
  });

  final String name;
  final WidgetBuilder build;

  /// Whether it moves for ever, so that nothing waits for it to rest.
  final bool moves;

  /// The window it is pictured in. Without one, that is the window of a phone.
  final Size? window;

  /// What is done on it before it is pictured, as the steps of a case. The page of the gallery shows
  /// it before them.
  final List<Map<String, Object?>> steps;
}

/// One page, which the command line opens by its [name].
class GalleryPage {
  const GalleryPage(this.name, this.examples);

  final String name;
  final List<GalleryExample> examples;

  /// `dropdown-menu` is called "Dropdown menu".
  String get title =>
      name[0].toUpperCase() + name.substring(1).replaceAll('-', ' ');
}

/// Every page of the gallery, in the order of its list.
/// The page of a component is found by its contract.
final List<GalleryPage> galleryPages = [
  tokensPage,
  motionPage,
  ...componentPages,
];
