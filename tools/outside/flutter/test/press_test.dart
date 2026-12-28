import 'package:flutter_test/flutter_test.dart';
import 'package:outside/both.dart';
import 'package:outside/main.dart';

void main() {
  testWidgets('a press on the Button turns the Switch on', (tester) async {
    await tester.pumpWidget(const Application());
    bool isOn() => tester.widget<PmSwitch>(find.byType(PmSwitch)).checked;
    final before = isOn();
    await tester.tap(find.byType(PmButton));
    await tester.pumpAndSettle();
    expect((before: before, after: isOn()), (before: false, after: true));
    expect(tester.widget<Switch>(find.byType(Switch)).value, isTrue);
  });
}
