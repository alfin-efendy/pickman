import 'package:flutter/widgets.dart';

import '../examples.g.dart';
import '../mounted.dart';
import '../mounts.g.dart';
import '../pages.dart';

/// One page for each built component, with the examples of its file in design/gallery/.
final List<GalleryPage> componentPages = [
  for (final MapEntry(key: name, value: component) in mountedComponents.entries)
    componentPage(
      name,
      component,
      componentExamples[name]!,
      changes: componentChanges[name]!,
    ),
];

/// The page of one component. Its first example is written by hand, and the others are mounted from
/// what their file says, alone or in their fixture. The steps and the window of an example count
/// only where it is pictured.
GalleryPage componentPage(
  String name,
  MountedComponent component,
  List<Map<String, Object?>> examples, {
  Map<String, String> changes = const {},
}) => GalleryPage(name, [
  for (final (index, example) in examples.indexed)
    GalleryExample(
      example['name']! as String,
      // As wide as its content, as in an application.
      (context) => Align(
        alignment: AlignmentDirectional.centerStart,
        heightFactor: 1,
        child: index == 0
            ? component.example(context)
            : _scaled(
                context,
                example['textScale'] as num?,
                Mounted(
                  mount: switch (example['fixture']) {
                    final String fixture => component.fixtures[fixture]!,
                    _ => component.mount!,
                  },
                  options: example['with'] as Map<String, Object?>? ?? const {},
                  changes: changes,
                ),
              ),
      ),
      moves: example['moves'] as bool? ?? false,
      window: switch (example['window']) {
        {'width': final num width, 'height': final num height} => Size(
          width.toDouble(),
          height.toDouble(),
        ),
        _ => null,
      },
      steps: (example['do'] as List<Object?>? ?? const []).cast(),
    ),
]);

/// An example with a text size of its own. Where the user has set one too, the larger one holds.
Widget _scaled(BuildContext context, num? scale, Widget child) {
  final ofUser = MediaQuery.textScalerOf(context).scale(1);
  if (scale == null || ofUser != 1 && ofUser >= scale) return child;
  return MediaQuery(
    data: MediaQuery.of(context)
        .copyWith(textScaler: TextScaler.linear(scale.toDouble())),
    child: child,
  );
}
