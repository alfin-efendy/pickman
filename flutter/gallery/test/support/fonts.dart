import 'dart:convert';

import 'package:flutter/services.dart';

/// The families of pickman in the bundle of this application, each with its files.
Future<Map<String, List<String>>> fontFamilies() async {
  final manifest = jsonDecode(
    await rootBundle.loadString('FontManifest.json'),
  ) as List<Object?>;
  return {
    for (final entry in manifest.cast<Map<String, Object?>>())
      if ((entry['family']! as String).startsWith('packages/pickman/'))
        entry['family']! as String: [
          for (final font
              in (entry['fonts']! as List<Object?>)
                  .cast<Map<String, Object?>>())
            font['asset']! as String,
        ],
  };
}

/// Loads them. Until then a test draws every letter as a box.
Future<void> loadFonts() async {
  for (final MapEntry(key: family, value: files)
      in (await fontFamilies()).entries) {
    final loader = FontLoader(family);
    for (final file in files) {
      loader.addFont(rootBundle.load(file));
    }
    await loader.load();
  }
}
