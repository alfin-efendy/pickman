// What the tests of the controls share: an application around a control, and a look at what it draws.

import 'dart:ui' show CheckedState, SemanticsFlags, Tristate;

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

/// Every node that a screen reader gets, from the outside to the inside. One that is merged into another is
/// a part of that.
List<SemanticsNode> allAnnounced(WidgetTester tester) {
  final nodes = <SemanticsNode>[];
  bool visit(SemanticsNode node) {
    if (!node.isMergedIntoParent) nodes.add(node);
    node.visitChildren(visit);
    return true;
  }

  visit(tester.binding.renderViews.single.debugSemantics!);
  return nodes;
}

/// What the engines of Flutter ask a phone to announce, frame by frame. Neither uses the role for this, and both
/// forget a node that has left the tree. Beside that, each has rules of its own:
///
/// - Android sends an event when the label of a live region differs from the last that it got for that node
///   (`didChangeLabel` in `AccessibilityBridge.java`). So it says nothing when a text that stands there becomes a live
///   region. One that is hidden, such as a row of a list below the edge, it passes over and yet keeps the label of
///   (`updateSemantics`). So it says that one neither then nor when it comes into view.
/// - iOS says a live region when its node was none before, or had another label, also when it is hidden
///   (`nodeShouldTriggerAnnouncement` in `SemanticsObject.mm`). A node that changes into something else, such as a
///   text field, is a new one to it (`GetOrCreateObject` in `accessibility_bridge.mm`).
class PhoneEar {
  PhoneEar(this.tester) : _handle = tester.ensureSemantics();

  final WidgetTester tester;
  final SemanticsHandle _handle;
  final android = <String>[];
  final ios = <String>[];

  var _android = <int, String>{};
  var _ios = <int, ({String label, bool isLive, Object kind})>{};

  /// Listens to the frame that was drawn last.
  void listen() {
    final all = {
      for (final node in allAnnounced(tester)) node.id: node.getSemanticsData(),
    };
    _listenOnAndroid(all);
    _listenOnIos(all);
  }

  int? _source;

  /// The event carries only a node id. What TalkBack finds when it asks for that node later, if it is still live.
  String? get liveOnRequest {
    for (final node in allAnnounced(tester)) {
      if (node.id != _source) continue;
      final SemanticsData(:label, flagsCollection: flags) = node
          .getSemanticsData();
      if (!flags.isHidden && flags.isLiveRegion) return label;
    }
    return null;
  }

  void _listenOnAndroid(Map<int, SemanticsData> all) {
    for (final MapEntry(key: id, value: data) in all.entries) {
      final SemanticsData(:label, flagsCollection: flags) = data;
      if (flags.isHidden || !flags.isLiveRegion || label == '') continue;
      if (_android[id] != label) {
        _source = id;
        android.add(label);
      }
    }
    _android = {
      for (final MapEntry(:key, :value) in all.entries) key: value.label,
    };
  }

  void _listenOnIos(Map<int, SemanticsData> all) {
    final now = {
      for (final MapEntry(key: id, value: data) in all.entries)
        id: (
          label: data.label,
          isLive: data.flagsCollection.isLiveRegion,
          kind: _kindOf(data.flagsCollection),
        ),
    };
    for (final MapEntry(key: id, value: node) in now.entries) {
      if (!node.isLive || node.label == '') continue;
      final before = _ios[id];
      final isNew =
          before == null || !before.isLive || before.kind != node.kind;
      if (isNew || before.label != node.label) ios.add(node.label);
    }
    _ios = now;
  }

  static Object _kindOf(SemanticsFlags flags) => (
    flags.isTextField,
    flags.isReadOnly,
    flags.isChecked == CheckedState.none,
    flags.isToggled == Tristate.none,
    flags.hasImplicitScrolling,
  );

  Future<void> show(Widget widget) async {
    await tester.pumpWidget(widget);
    listen();
  }

  Future<void> elapse(int milliseconds) async {
    await tester.pump(Duration(milliseconds: milliseconds));
    listen();
  }

  Future<void> pass({int frames = 30}) async {
    for (var frame = 0; frame < frames; frame++) {
      await tester.pump(ms16);
      listen();
    }
  }

  void dispose() => _handle.dispose();
}

/// The one with this label.
SemanticsData announcedAs(WidgetTester tester, String label) =>
    allAnnounced(tester)
        .map((node) => node.getSemanticsData())
        .firstWhere(
          (data) => data.label == label,
          orElse: () => throw TestFailure('nothing is announced as "$label"'),
        );

/// What a screen reader gets by this name, each time that it is there.
List<SemanticsData> allAnnouncedAs(WidgetTester tester, String label) => [
  for (final node in allAnnounced(tester))
    if (node.getSemanticsData() case final data when data.label == label) data,
];

/// The label of what has the focus.
String? focusedLabel(WidgetTester tester) =>
    allAnnounced(tester)
        .map((node) => node.getSemanticsData())
        .where((data) => data.flagsCollection.isFocused == Tristate.isTrue)
        .firstOrNull
        ?.label;

/// Whether every press in the 48 by 48 around [middle] is told as [value], also at the four edges.
Future<void> expectPressArea(
  WidgetTester tester,
  Offset middle, {
  required List<String> told,
  required String value,
}) async {
  const edge = 23.5;
  for (final at in [
    for (var x = -edge; x <= edge; x++) Offset(x, 0),
    for (final x in [-edge, 0.0, edge])
      for (final y in [-edge, edge]) Offset(x, y),
  ]) {
    told.clear();
    await tester.tapAt(middle + at);
    await tester.pump();
    expect(told, [value], reason: 'a press $at beside its middle');
  }
}

/// The size of the window, in which one pixel is one of the kit.
void sizeWindow(WidgetTester tester, Size size) {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

/// An icon of an application that fills its room with the colour around it, or with one of its own.
class BoxIcon extends StatelessWidget {
  const BoxIcon({super.key, this.color});

  final Color? color;

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: 16,
    child: CustomPaint(
      painter: _BoxPainter(color ?? IconTheme.of(context).color!),
    ),
  );
}

class _BoxPainter extends CustomPainter {
  const _BoxPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) =>
      canvas.drawRect(Offset.zero & size, Paint()..color = color);

  @override
  bool shouldRepaint(_BoxPainter before) => color != before.color;
}

/// An icon of an application with a state of its own, which it changes by itself. It counts how often it
/// was mounted.
class LampIcon extends StatefulWidget {
  const LampIcon({super.key, this.isAlone = false});

  static const off = Color(0xFF2040C0);
  static const on = Color(0xFFC0E020);
  static var mounted = 0;

  /// Whether it draws itself again without what is around it.
  final bool isAlone;

  @override
  State<LampIcon> createState() => LampIconState();
}

class LampIconState extends State<LampIcon> {
  var _isOn = false;

  @override
  void initState() {
    super.initState();
    LampIcon.mounted++;
  }

  void toggle() => setState(() => _isOn = !_isOn);

  @override
  Widget build(BuildContext context) {
    final lamp = BoxIcon(color: _isOn ? LampIcon.on : LampIcon.off);
    return widget.isAlone ? RepaintBoundary(child: lamp) : lamp;
  }
}
