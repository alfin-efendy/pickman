// An application may have widgets of Material and Cupertino beside those of the kit. A Switch reaches
// 10 up and 10 down for a finger, and what stands there goes on hearing what is its own. The tests of
// the kit itself stand in flutter/pickman/test/theme/press_beside_test.dart and import neither package.

// ignore: deprecated_member_use, there is no dependency for the package that follows it
import 'package:flutter/cupertino.dart' show CupertinoSlider;
// ignore: deprecated_member_use, as above
import 'package:flutter/material.dart'
    show Material, MaterialApp, SelectionArea, Slider;
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

void main() {
  /// How often the Switch was pressed.
  late int presses;

  /// What the slider was set to.
  late List<double> values;
  setUp(() {
    presses = 0;
    values = [];
  });

  /// [neighbour] on top of a Switch. Both begin at the left.
  Widget above(
    Widget neighbour, {
    Widget Function(Widget child) around = _nothing,
  }) => PmTheme(
    child: MaterialApp(
      home: Material(
        child: Center(
          child: around(
            Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                neighbour,
                PmSwitch(label: 'Motion', onCheckedChange: (_) => presses++),
              ],
            ),
          ),
        ),
      ),
    ),
  );

  /// 5 above the Switch.
  Offset beside(WidgetTester tester) =>
      tester.getRect(find.byType(PmSwitch)).topCenter - const Offset(0, 5);

  Future<void> dragRight(WidgetTester tester) async {
    final finger = await tester.startGesture(beside(tester));
    for (var i = 0; i < 10; i++) {
      await finger.moveBy(const Offset(10, 0));
      await tester.pump(const Duration(milliseconds: 16));
    }
    await finger.up();
    await tester.pumpAndSettle();
  }

  testWidgets('a Slider beside a Switch keeps its press and its drag', (
    tester,
  ) async {
    await tester.pumpWidget(
      above(
        SizedBox(width: 200, child: Slider(value: 0.5, onChanged: values.add)),
      ),
    );
    await tester.tapAt(beside(tester));
    expect(values, isNotEmpty);
    values.clear();
    await dragRight(tester);
    expect(values, isNotEmpty);
    expect(presses, 0);
  });

  testWidgets('a CupertinoSlider beside a Switch keeps its drag', (
    tester,
  ) async {
    await tester.pumpWidget(
      above(
        SizedBox(
          width: 200,
          child: CupertinoSlider(value: 0, onChanged: values.add),
        ),
      ),
    );
    await dragRight(tester);
    expect(values, isNotEmpty);
    expect(presses, 0);
  });

  testWidgets('a text that can be selected leaves the press to the Switch', (
    tester,
  ) async {
    await tester.pumpWidget(
      above(
        const Text('Motion', style: TextStyle(fontSize: 40)),
        around: (child) => SelectionArea(child: child),
      ),
    );
    await tester.tapAt(beside(tester));
    expect(presses, 1);
  });
}

Widget _nothing(Widget child) => child;
