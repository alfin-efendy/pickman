// The page of the gallery on a phone: the keyboard covers the lower part of the window, and a field that was tapped
// there has to be in sight all the same.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/gallery.dart';
import 'package:pickman_gallery/pages.dart';

const _window = Size(390, 812);
const _keyboard = 300.0;

void main() {
  /// The text field of an example, unless it says itself that it takes no text.
  Finder fieldIn(String example) => find.descendant(
    of: find.byKey(ValueKey('example-$example')),
    matching: find.byWidgetPredicate(
      (one) => switch (one) {
        PmInput(:final disabled, :final readOnly) ||
        PmTextarea(:final disabled, :final readOnly) => !disabled && !readOnly,
        _ => false,
      },
    ),
  );

  for (final name in ['input', 'textarea', 'input-group', 'field']) {
    testWidgets('$name: a field that is tapped stands above the keyboard, and '
        'the page goes back to the edge behind it', (tester) async {
      tester.view
        ..devicePixelRatio = 1
        ..physicalSize = _window;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(PmGallery(page: name));
      await tester.pumpAndSettle();

      final page = galleryPages.firstWhere((page) => page.name == name);
      final position = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position;
      final last = position.maxScrollExtent;
      var tried = 0;
      for (final GalleryExample(name: example) in page.examples) {
        final field = fieldIn(example);
        // The Input in a disabled Field does not say so itself.
        if (example.startsWith('disabled') || field.evaluate().isEmpty) {
          continue;
        }
        // As low in the window as it gets.
        await Scrollable.ensureVisible(tester.element(field), alignment: 1);
        await tester.pumpAndSettle();
        await tester.tap(field);
        tester.view.viewInsets = const FakeViewPadding(bottom: _keyboard);
        await tester.pumpAndSettle();
        final text = find.descendant(
          of: field,
          matching: find.byType(EditableText),
        );
        final editable = tester.state<EditableTextState>(text).renderEditable;
        expect(editable.hasFocus, isTrue, reason: example);
        final caret = editable.getLocalRectForCaret(editable.selection!.extent);
        final foot = editable.localToGlobal(caret.bottomLeft).dy;
        expect(
          foot,
          lessThan(_window.height - _keyboard),
          reason: '$example: the caret',
        );
        tester.view.viewInsets = FakeViewPadding.zero;
        await tester.pumpAndSettle();
        tried++;
      }
      expect(tried, greaterThan(3));
      expect(position.maxScrollExtent, last);
    });
  }
}
