// What the tests of the controls share: an application around a control, and a look at what it draws.

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/theme/report.dart';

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

const _screen = ValueKey('screen');

/// An application that shows [child] in the middle of its window of 800 by 600.
Widget app(
  Widget child, {
  bool reduced = false,
  PmMode mode = PmMode.light,
  PmWords words = PmWords.english,
  TextDirection direction = TextDirection.ltr,
}) => RepaintBoundary(
  key: _screen,
  child: PmTheme(
    mode: mode,
    motion: reduced ? PmMotionSetting.reduced : PmMotionSetting.system,
    words: words,
    child: WidgetsApp(
      color: PmColors.light.background,
      builder: (_, _) => Directionality(
        textDirection: direction,
        // Tab starts from here, as from a route.
        child: ColoredBox(
          // The page, as an application paints it.
          color:
              (mode == PmMode.dark ? PmColors.dark : PmColors.light).background,
          child: FocusScope(autofocus: true, child: Center(child: child)),
        ),
      ),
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

/// What the screen shows, point by point. A test draws every letter as a box, so a point in the middle of
/// one has the colour of the text.
class Shown {
  Shown._(this._bytes, this._width);

  final ByteData _bytes;
  final int _width;

  Color at(Offset point) {
    final start = (point.dy.floor() * _width + point.dx.floor()) * 4;
    return Color.fromARGB(
      _bytes.getUint8(start + 3),
      _bytes.getUint8(start),
      _bytes.getUint8(start + 1),
      _bytes.getUint8(start + 2),
    );
  }

  /// Every colour in [place].
  Set<Color> within(Rect place) => {
    for (var x = place.left.ceil(); x < place.right.floor(); x++)
      for (var y = place.top.ceil(); y < place.bottom.floor(); y++)
        at(Offset(x.toDouble(), y.toDouble())),
  };
}

Future<Shown> shownBy(WidgetTester tester) async {
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(_screen),
  );
  return (await tester.runAsync(() async {
    final image = await boundary.toImage();
    final bytes = await image.toByteData();
    final width = image.width;
    image.dispose();
    return Shown._(bytes!, width);
  }))!;
}

/// What development builds report while [body] runs, without anything that was reported before.
Future<List<String>> reportsOf(Future<void> Function() body) async {
  final lines = <String>[];
  final print = debugPrint;
  forgetReports();
  debugPrint = (message, {wrapWidth}) => lines.add(message ?? '');
  try {
    await body();
  } finally {
    debugPrint = print;
    forgetReports();
  }
  return lines;
}

/// Every node that a screen reader gets, from the outside to the inside.
List<SemanticsNode> allAnnounced(WidgetTester tester) {
  final nodes = <SemanticsNode>[];
  bool visit(SemanticsNode node) {
    nodes.add(node);
    node.visitChildren(visit);
    return true;
  }

  visit(tester.binding.renderViews.single.debugSemantics!);
  return nodes;
}

/// The one with this label.
SemanticsData announcedAs(WidgetTester tester, String label) =>
    allAnnounced(tester)
        .map((node) => node.getSemanticsData())
        .firstWhere(
          (data) => data.label == label,
          orElse: () => throw TestFailure('nothing is announced as "$label"'),
        );

/// The size of the window, in which one pixel is one of the kit.
void sizeWindow(WidgetTester tester, Size size) {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}
