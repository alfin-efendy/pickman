// The page of a trial component, for the tests of the pictures and of the sweeps.

import 'package:flutter/widgets.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/pages.dart';
import 'package:pickman_gallery/pages/components.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';

/// One example of a trial component, from what its file in design/gallery/ would say.
GalleryExample exampleOf(Mount mount, [Json example = const {}]) =>
    componentPage(
      'trial',
      MountedComponent(mount: mount, example: (_) => const SizedBox.shrink()),
      [
        // The first one would be written by hand.
        {'name': 'by-hand'},
        {'name': 'trial', ...example},
      ],
      changes: trial.changes,
    ).examples.last;
