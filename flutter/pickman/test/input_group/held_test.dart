// A press of a Button belongs to the Button, not to its place in the list.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'input_group_test.dart' show button, limit, show, small;

void main() {
  for (final keyed in [true, false]) {
    testWidgets('a Button that moves away and comes back has lost the press, '
        'keyed: $keyed', (tester) async {
      final told = <String>[];
      Widget at({required bool more}) => show(
        PmInputGroup(
          input: limit,
          endButtons: [
            PmButton(
              key: keyed ? const ValueKey('save') : null,
              label: 'Save',
              size: PmButtonSize.sm,
              onPress: () => told.add('Save'),
            ),
            if (more) small('More'),
          ],
        ),
      );
      await tester.pumpWidget(at(more: false));
      final place = tester.getCenter(button('Save'));
      final finger = await tester.startGesture(place);
      await tester.pumpWidget(at(more: true));
      expect(tester.getRect(button('More')).contains(place), isTrue);
      await tester.pumpWidget(at(more: false));
      await finger.up();
      expect(told, isEmpty);
      await tester.tapAt(place);
      expect(told, ['Save']);
    });
  }

  testWidgets('a new label can keep the same accessible name', (tester) async {
    final told = <String>[];
    Widget at(String label) => show(
      PmInputGroup(
        input: limit,
        startButtons: [
          PmButton(
            label: label,
            accessibleName: 'Save as a copy',
            size: PmButtonSize.sm,
            onPress: () => told.add(label),
          ),
        ],
      ),
    );
    await tester.pumpWidget(at('Save'));
    final finger = await tester.startGesture(tester.getCenter(button('Save')));
    await tester.pumpWidget(at('Save as'));
    await finger.up();
    expect(told, isEmpty);
    await tester.tap(button('Save as'));
    expect(told, ['Save as']);
  });
}
