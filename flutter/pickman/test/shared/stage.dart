// What the tests of the controls share: an application around a control, and a look at what it draws.

import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

const ms16 = Duration(milliseconds: 16);
const ms50 = Duration(milliseconds: 50);
const ms80 = Duration(milliseconds: 80);
const ms160 = Duration(milliseconds: 160);

const german = PmWords(
  close: 'Schließen',
  back: 'Zurück',
  noResults: 'Keine Treffer',
  oneResult: '1 Treffer',
  results: '{count} Treffer',
  loading: 'Lädt',
  notifications: 'Mitteilungen',
  cut: 'Ausschneiden',
  copy: 'Kopieren',
  paste: 'Einfügen',
  selectAll: 'Alles auswählen',
);

/// An application that shows [child] in the middle of its window of 800 by 600.
Widget app(
  Widget child, {
  bool reduced = false,
  PmMode mode = PmMode.light,
  PmWords words = PmWords.english,
  TextDirection direction = TextDirection.ltr,
}) => PmTheme(
  mode: mode,
  motion: reduced ? PmMotionSetting.reduced : PmMotionSetting.system,
  words: words,
  child: WidgetsApp(
    color: PmColors.light.background,
    builder: (_, _) => Directionality(
      textDirection: direction,
      // Tab starts from here, as from a route.
      child: FocusScope(autofocus: true, child: Center(child: child)),
    ),
  ),
);

/// A rounded rectangle on the screen. [width] is that of a line, and null for a fill.
typedef Drawn = ({RRect shape, Color color, double? width});

/// Every rounded rectangle that a component draws, from the bottom to the top.
List<Drawn> drawnBy(Finder component) {
  final all = <Drawn>[];
  expect(
    component,
    paints..everything((method, arguments) {
      if (method == #drawRRect) {
        final paint = arguments[1] as Paint;
        all.add((
          shape: arguments[0] as RRect,
          // As the tokens write it. A Paint keeps less of a colour than a Color does.
          color: Color(paint.color.toARGB32()),
          width: paint.style == PaintingStyle.stroke ? paint.strokeWidth : null,
        ));
      }
      return true;
    }),
  );
  return all;
}

/// The lowest fill that a component draws, or null when it draws none.
Color? fillOf(Finder component) =>
    drawnBy(component).where((one) => one.width == null).firstOrNull?.color;

/// The focus line, which is the only line that is 2 wide, or null when it does not show.
Drawn? ringOf(Finder component) =>
    drawnBy(component).where((one) => one.width == 2).firstOrNull;

/// A mouse or a pen over [at], which goes away with the test.
Future<TestGesture> hoverOver(
  WidgetTester tester,
  Offset at, {
  PointerDeviceKind kind = PointerDeviceKind.mouse,
}) async {
  final pointer = await tester.createGesture(kind: kind);
  await pointer.addPointer(location: Offset.zero);
  addTearDown(pointer.removePointer);
  await pointer.moveTo(at);
  await tester.pump();
  return pointer;
}

Future<void> tab(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  await tester.pump();
}

/// What a screen reader gets of a component.
SemanticsNode announced(WidgetTester tester, Finder component) =>
    tester.getSemantics(
      find.descendant(of: component, matching: find.byType(Semantics)).first,
    );
