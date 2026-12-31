// What the tests of Input and Textarea share.

import 'dart:async';

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart';

const light = PmColors.light;

/// The size of the text styles `body` and `code`, and the height of their line. A test draws each letter as
/// a box that is as wide and as high as the size.
const letter = 14.0;
const line = 20.0;

/// The application of the other tests, with an overlay, which every text field of Flutter needs.
Widget page(
  Widget child, {
  bool reduced = false,
  PmMode mode = PmMode.light,
  TextDirection direction = TextDirection.ltr,
}) => app(
  Overlay.wrap(child: Center(child: child)),
  reduced: reduced,
  mode: mode,
  direction: direction,
);

/// All that a field asks of the keyboard of the system.
Map<String, dynamic> request({
  required TextInputType type,
  TextInputAction action = TextInputAction.done,
  bool isCorrected = true,
  bool isSuggested = true,
  bool isObscured = false,
}) => {
  'viewId': 0,
  'inputType': type.toJson(),
  'inputAction': '$action',
  'actionLabel': null,
  'readOnly': false,
  'obscureText': isObscured,
  'autocorrect': isCorrected,
  'enableSuggestions': isSuggested,
  'enableIMEPersonalizedLearning': !isObscured,
  // The numbers of the two enums, in which 1 stands for what corrects.
  'smartDashesType': isCorrected ? '1' : '0',
  'smartQuotesType': isCorrected ? '1' : '0',
  'enableInlinePrediction': null,
  'enableInteractiveSelection': true,
  'textCapitalization': 'TextCapitalization.none',
  'keyboardAppearance': 'Brightness.light',
  'contentCommitMimeTypes': <String>[],
  // It names itself, and says nothing of what it is for.
  'autofill': containsPair('hints', isEmpty),
  'enableDeltaModel': false,
  'hintLocales': null,
};

/// Holds a text, as an application does.
class Writing extends StatefulWidget {
  const Writing(this.field, {super.key, this.start = '', this.takes = _asItIs});

  /// The text field, with the text that the application has.
  final Widget Function(String value, ValueChanged<String> onValueChange) field;

  final String start;

  /// What the application makes of a new text. Null: it keeps the one that it has.
  final String? Function(String value) takes;

  static String? _asItIs(String value) => value;

  @override
  State<Writing> createState() => WritingState();
}

class WritingState extends State<Writing> {
  late String value = widget.start;

  /// Every text that the field has told.
  final told = <String>[];

  void set(String next) => setState(() => value = next);

  @override
  Widget build(BuildContext context) => widget.field(value, (next) {
    told.add(next);
    if (widget.takes(next) case final taken?) set(taken);
  });
}

extension Fields on WidgetTester {
  WritingState get writing => state(find.byType(Writing));

  EditableTextState get editable => state(find.byType(EditableText));

  TextEditingValue get shown => editable.textEditingValue;

  /// What is selected in the field.
  String get selected => shown.selection.textInside(shown.text);

  /// The point behind so many letters of the first line that is shown.
  Offset letterAt(double index) =>
      getTopLeft(find.byType(EditableText)) + Offset(index * letter, line / 2);

  /// A text that comes from the keyboard of the system, in place of all that is there.
  Future<void> write(String text, {TextRange composing = TextRange.empty}) {
    testTextInput.updateEditingValue(
      TextEditingValue(
        text: text,
        selection: TextSelection.collapsed(offset: text.length),
        composing: composing,
      ),
    );
    return pump();
  }

  /// Enter on the keyboard of the system.
  Future<void> enter() async {
    await testTextInput.receiveAction(TextInputAction.done);
    await pump();
  }

  Future<void> strike(
    LogicalKeyboardKey key, {
    LogicalKeyboardKey? holding,
  }) async {
    if (holding != null) await sendKeyDownEvent(holding);
    await sendKeyEvent(key);
    if (holding != null) await sendKeyUpEvent(holding);
    await pump();
  }

  /// `undo` or `redo` as an iPhone asks for it, with three fingers or by a shake: it comes to the history of
  /// Flutter itself, and not as a key.
  Future<void> phoneUndo(String direction) async {
    const channel = SystemChannels.undoManager;
    await binding.defaultBinaryMessenger.handlePlatformMessage(
      channel.name,
      channel.codec.encodeMethodCall(
        MethodCall('UndoManagerClient.handleUndo', [direction]),
      ),
      null,
    );
    await pump();
  }

  /// What an iPhone is told each time of what it can undo.
  List<Object?> toldOfUndo() {
    final told = <Object?>[];
    final messenger = binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.undoManager, (
      call,
    ) async {
      if (call.method == 'UndoManager.setUndoState') told.add(call.arguments);
      return null;
    });
    addTearDown(
      () =>
          messenger.setMockMethodCallHandler(SystemChannels.undoManager, null),
    );
    return told;
  }

  /// The clipboard of this test, with [text] in it.
  Clip clipboard([String? text]) {
    final clip = Clip()..text = text;
    final messenger = binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      switch (call.method) {
        case 'Clipboard.setData':
          clip.text =
              (call.arguments as Map<Object?, Object?>)['text'] as String?;
        case 'Clipboard.getData':
          await clip.gives?.future;
          return {'text': clip.text};
        case 'Clipboard.hasStrings':
          clip.asked++;
          await clip.answers?.future;
          if (clip.fails) throw PlatformException(code: 'no clipboard');
          return {'value': clip.text?.isNotEmpty ?? false};
        case 'ContextMenu.showSystemContextMenu':
          clip.menus++;
          clip.menu = SystemMenu.of(call.arguments as Map<Object?, Object?>);
        case 'ContextMenu.hideSystemContextMenu':
          clip.menu = null;
      }
      return null;
    });
    addTearDown(
      () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    return clip;
  }
}

/// The menu of an iPhone for a text: where it points to, and the names of its entries.
class SystemMenu {
  SystemMenu.of(Map<Object?, Object?> asked)
    : place = switch (asked['targetRect']) {
        {
          'x': final double x,
          'y': final double y,
          'width': final double width,
          'height': final double height,
        } =>
          Rect.fromLTWH(x, y, width, height),
        final other => throw TestFailure('$other is no place'),
      },
      items = [
        for (final item in asked['items']! as List<Object?>)
          _nameOf((item! as Map<Object?, Object?>)['type']! as String),
      ];

  final Rect place;
  final List<String> items;

  static String _nameOf(String type) => type.split('.').last;
}

class Clip {
  String? text;

  /// The menu that the system shows, or null while it shows none.
  SystemMenu? menu;

  /// How often it was asked to show one.
  int menus = 0;

  /// How often somebody has asked whether there is a text in it.
  int asked = 0;

  /// The answer to that waits for this one.
  Completer<void>? answers;

  /// The text that is in it waits for this one.
  Completer<void>? gives;

  /// Whether the system has only an error for an answer.
  bool fails = false;
}

/// The line of a frame, and the ring outside it where there is one.
typedef Frame = ({({Color color, double width}) line, Color? ring});

/// The frame that a field draws now.
Frame frameOf(Finder field) {
  final all = drawnBy(field).where((one) => one.width != null).toList();
  expect(all, isNotEmpty, reason: 'it draws no line');
  final first = all.first;
  for (final other in all.skip(1)) {
    expect(other.width, 2, reason: 'the width of the ring');
    expect(
      other.shape.outerRect.inflate(-1),
      first.shape.outerRect.inflate(first.width! / 2),
      reason: 'the ring begins at the edge',
    );
  }
  expect(all.length, lessThan(3));
  return (
    line: (color: first.color, width: first.width!),
    ring: all.skip(1).firstOrNull?.color,
  );
}

/// How far the text of a field stands from where it stood when this was called.
double Function() moveOf(WidgetTester tester) {
  double now() => tester.getTopLeft(find.byType(EditableText)).dx;
  final start = now();
  return () => now() - start;
}

/// Every opacity below 1 that [field] is drawn with, one inside the other.
List<double> dimsOf(WidgetTester tester, Finder field) {
  final dims = <double>[];
  void visit(RenderObject object) {
    final opacity = switch (object) {
      RenderOpacity(:final opacity) => opacity,
      RenderAnimatedOpacity(:final opacity) => opacity.value,
      _ => 1.0,
    };
    if (opacity != 1) dims.add(opacity);
    object.visitChildren(visit);
  }

  visit(tester.renderObject(field));
  return dims;
}
