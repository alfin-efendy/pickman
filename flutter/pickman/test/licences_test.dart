// The licence page of an application, which Flutter fills from the LICENSE of each package it uses.

import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

/// What the file gives to `LicenseRegistry`. The tool of Flutter splits it at a line of 80 hyphens and
/// takes the names in front of each licence, and the application makes these entries of it. The tests
/// have an empty registry, and an old bundle of assets after a change of the file.
List<LicenseEntry> _licencesIn(String file) => [
  for (final licence in file.split('\n${'-' * 80}\n'))
    if (licence.indexOf('\n\n') case final split)
      LicenseEntryWithLineBreaks(
        licence.substring(0, split).split('\n'),
        licence.substring(split + 2),
      ),
];

String _textOf(LicenseEntry licence) =>
    [for (final paragraph in licence.paragraphs) paragraph.text].join('\n');

void main() {
  test('the licence page names pickman and its two fonts, each with a licence '
      'of its own', () {
    final licences = _licencesIn(File('LICENSE').readAsStringSync());
    expect(
      [for (final licence in licences) licence.packages.toList()],
      [
        ['pickman'],
        ['Inter'],
        ['JetBrains Mono'],
      ],
    );
    final [pickman, inter, mono] = licences.map(_textOf).toList();
    String file(String path) => _textOf(
      LicenseEntryWithLineBreaks(const [], File(path).readAsStringSync()),
    );
    expect(pickman, startsWith('MIT License\n'));
    expect(pickman, file('../../LICENSE'));
    expect(inter, file('fonts/Inter-LICENSE.txt'));
    expect(mono, file('fonts/JetBrainsMono-OFL.txt'));
  });
}
