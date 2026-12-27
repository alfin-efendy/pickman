// The gallery of Flutter: every page of every component, with switches for mode, accent and reduced
// motion. `bun run gallery flutter [page]` opens it and hands on what it was asked as defines, which
// reach a phone as well as a window.

import 'package:flutter/widgets.dart';

import 'gallery.dart';

void main() {
  runApp(
    const PmGallery(
      page: String.fromEnvironment('page'),
      mode: String.fromEnvironment('mode'),
      accent: String.fromEnvironment('accent'),
      motion: String.fromEnvironment('motion'),
    ),
  );
}
