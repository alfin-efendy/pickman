// How wide a panel is with a text field or a Field in it: as wide as it may be. The web and egui have the same numbers in
// tests of their own.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/selection_stage.dart' show part;
import '../shared/text_stage.dart';

const _items = [PmRadioGroupItem(value: 'a', label: 'A')];

PmField _field(Widget control, {String? error}) => PmField(
  label: 'Your own',
  description: 'Kept here.',
  error: error,
  control: control,
);

final _all = <String, Widget>{
  'Input': const PmInput(label: 'Name'),
  'Textarea': const PmTextarea(label: 'Name'),
  'Input Group': const PmInputGroup(
    end: 'per day',
    input: PmInput(label: 'Name'),
  ),
  'Field': _field(const PmInput()),
  'Field with a long error': _field(const PmInput(), error: 'So it is. ' * 20),
  'Field with a Checkbox': _field(const PmCheckbox(label: 'On')),
  'Field with a Switch': _field(const PmSwitch(label: 'On')),
  'Field with a Radio Group': _field(const PmRadioGroup(items: _items)),
};

void main() {
  /// How wide the thing and the panel around it are.
  Future<List<double>> widths(
    WidgetTester tester,
    Widget content, {
    double window = 1200,
    double scale = 1,
  }) async {
    final size = Size(window, 600);
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = size;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MediaQuery(
        data: MediaQueryData(size: size, textScaler: TextScaler.linear(scale)),
        child: page(
          PmPopover(
            open: true,
            label: 'Settings',
            trigger: const PmButton(label: 'Settings'),
            content: content,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return [
      tester.getSize(find.byWidget(content)).width,
      tester.getSize(part('panel')).width,
    ];
  }

  for (final MapEntry(key: name, value: content) in _all.entries) {
    testWidgets('$name is as wide in a panel as that allows', (tester) async {
      for (final scale in [1.0, 2.0]) {
        expect(await widths(tester, content, scale: scale), [288, 320]);
        // 8 stay free at each side of the window.
        expect(await widths(tester, content, window: 320, scale: scale), [
          272,
          304,
        ]);
      }
    });
  }

  testWidgets('a width from outside counts, and two share the room', (
    tester,
  ) async {
    const narrow = SizedBox(width: 120, child: PmInput(label: 'Name'));
    expect(await widths(tester, narrow), [120, 152]);
    const row = Row(
      spacing: 8,
      children: [
        Expanded(child: PmInput(label: 'From')),
        Expanded(child: PmInput(label: 'To')),
      ],
    );
    expect(await widths(tester, row), [288, 320]);
    expect(tester.getSize(find.byType(PmInput).first).width, 140);
  });

  testWidgets('a panel without any of them is as wide as its content', (
    tester,
  ) async {
    const plain = SizedBox(width: 100, height: 20);
    expect(await widths(tester, plain), [100, 132]);
  });
}
