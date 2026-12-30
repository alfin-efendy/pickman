// How the handles and the toolbar look, with the numbers of the contract of Input, and the gestures that need more
// than a tap or a long press.

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/input_group_scope.dart';
import 'package:pickman/src/shared/text_frame.dart';
import 'package:pickman/src/input/look.g.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

const _computers = TargetPlatformVariant({
  TargetPlatform.windows,
  TargetPlatform.linux,
  TargetPlatform.macOS,
});

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  Widget field({String start = name, bool readOnly = false}) => SizedBox(
    width: 500,
    child: Writing(
      (value, onValueChange) => PmInput(
        label: 'Name',
        value: value,
        onValueChange: onValueChange,
        readOnly: readOnly,
      ),
      start: start,
    ),
  );

  Future<Clip> show(WidgetTester tester, {bool readOnly = false}) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field(readOnly: readOnly)));
    return clip;
  }

  for (final (mode, colors) in [
    (PmMode.light, PmColors.light),
    (PmMode.dark, PmColors.dark),
  ]) {
    testWidgets('a handle is a drop with its point at the text, ${mode.name}', (
      tester,
    ) async {
      tester.clipboard('copied');
      await tester.pumpWidget(page(field(), mode: mode));
      await tester.selectWordAt(2.5);
      final shown = await shownBy(tester);
      for (final (drop, point, other) in [
        (tester.handles[0], const Offset(19, 1), const Offset(1, 1)),
        (tester.handles[1], const Offset(1, 1), const Offset(19, 1)),
      ]) {
        expect(drop.size, const Size(20, 20));
        expect(shown.at(drop.topLeft + point), colors.primaryOutline);
        expect(shown.at(drop.center), colors.primaryOutline);
        for (final round in [
          other,
          const Offset(1, 19),
          const Offset(19, 19),
        ]) {
          expect(
            shown.at(drop.topLeft + round),
            isNot(colors.primaryOutline),
            reason: 'round at $round',
          );
        }
      }
    });
  }

  testWidgets('the toolbar has the numbers of its contract', (tester) async {
    await show(tester);
    await tester.selectWordAt(2.5);
    final toolbar = tester.toolbar!;
    // Rows of 48 with 8 above and below.
    expect(toolbar.height, 64);
    expect(toolbar.width, lessThanOrEqualTo(320));
    final [shadow, fill, line] = drawnBy(part('toolbar')).take(3).toList();
    expect(shadow.width, isNull);
    expect(fill.color, light.background);
    expect(fill.shape.tlRadiusX, PmRadius.base.panel);
    expect((line.color, line.width), (light.border, 1));
    final cut = tester.getRect(part('toolbarItem/cut'));
    expect(cut.topLeft, toolbar.topLeft + const Offset(8, 8));
    expect(cut.height, 48);
    expect(tester.getRect(word('Cut')).left, cut.left + 12);
    final text = tester.widget<Text>(word('Cut')).style!;
    expect((text.fontSize, text.fontWeight), (14, FontWeight.w500));
    expect(text.color, light.foreground);
  });

  testWidgets('few buttons share a toolbar of 192', (tester) async {
    await show(tester);
    for (var tap = 0; tap < 2; tap++) {
      await tester.tapAt(tester.letterAt(3.1));
      await tester.settleAll();
    }
    await tester.choose('Select all');
    await tester.choose('Cut');
    await tester.selectWordAt(0.5);
    expect(tester.words, ['Paste']);
    expect(tester.toolbar!.width, 192);
    final button = tester.getRect(part('toolbarItem/paste'));
    expect(button, tester.toolbar!.deflate(8));
    // Anywhere on it, and not only on the word.
    await tester.tapAt(button.centerRight - const Offset(4, 0));
    await tester.settleAll();
    expect(tester.writing.told.last, name);
  });

  testWidgets('a button fades to its fill under the finger and back', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(2.5);
    final copy = part('toolbarItem/copy');
    expect(fillOf(copy)?.a ?? 0, 0);
    final finger = await tester.startGesture(tester.getCenter(copy));
    await tester.pump();
    await tester.pump(ms80);
    expect(fillOf(copy)!.a, inExclusiveRange(0, light.hover.a));
    await tester.pump(ms80);
    expect(fillOf(copy), light.hover);
    await finger.moveBy(const Offset(0, -100));
    await tester.pump();
    await tester.pump(ms160);
    expect(fillOf(copy)?.a ?? 0, 0);
    await finger.up();
  });

  group('a gesture', () {
    testWidgets('of three taps selects the line, with its tools', (
      tester,
    ) async {
      await show(tester);
      for (var tap = 0; tap < 3; tap++) {
        await tester.tapAt(tester.letterAt(2.5));
        await tester.pump(ms50);
      }
      await tester.settleAll();
      expect(tester.selected, name);
      expect(tester.handles, hasLength(2));
      expect(tester.words, ['Cut', 'Copy', 'Paste']);
    }, variant: TargetPlatformVariant.all());

    testWidgets('of a long press that goes on takes the handles along', (
      tester,
    ) async {
      await show(tester);
      final finger = await tester.startGesture(tester.letterAt(2.5));
      await tester.pump(kLongPressTimeout + ms50);
      await finger.moveTo(tester.letterAt(9.5));
      await tester.pump();
      await tester.pump();
      expect(tester.selected, name);
      expect(tester.handles.last.left, tester.letters(0, 21).right);
      expect(tester.toolbar, isNull);
      await finger.up();
      await tester.settleAll();
      expect(tester.toolbar, isNotNull);
    }, variant: TargetPlatformVariant.all());

    testWidgets('of a finger that selects by dragging on a computer', (
      tester,
    ) async {
      await show(tester);
      final finger = await tester.startGesture(tester.letterAt(1));
      await finger.moveTo(tester.letterAt(4));
      await finger.moveTo(tester.letterAt(9));
      await tester.pump();
      expect(tester.toolbar, isNull);
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, name.substring(1, 9));
      expect(tester.handles, hasLength(2));
      expect(tester.toolbar, isNotNull);
    }, variant: _computers);
  });

  testWidgets('a handle that is dragged past the edge scrolls a long text', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        const SizedBox(
          width: 208,
          child: PmInput(label: 'Name', value: 'one two three four five six'),
        ),
      ),
    );
    await tester.selectWordAt(1.5);
    expect(tester.selected, 'one');
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(11 * letter, 0));
    for (var step = 0; step < 8; step++) {
      await finger.moveBy(const Offset(1, 0));
      await tester.pump();
    }
    await tester.pump();
    final text = tester.editable.renderEditable;
    expect(text.offset.pixels, greaterThan(3 * letter));
    // The start has gone out of view, and the end is at the edge.
    final [end] = tester.handles;
    expect(
      end.left,
      closeTo(tester.getRect(find.byType(PmInput)).right - 16, 4),
    );
    await finger.up();
    await tester.settleAll();
    expect(tester.selected.length, greaterThan(14));
    expect(tester.toolbar, isNotNull);
  }, variant: TargetPlatformVariant.all());

  testWidgets('Ctrl+C copies, and is a key that takes them away', (
    tester,
  ) async {
    final clip = await show(tester);
    await tester.selectWordAt(2.5);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
    await tester.settleAll();
    expect(tester.toolbar, isNotNull, reason: 'Ctrl alone does nothing');
    await tester.sendKeyEvent(LogicalKeyboardKey.keyC);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
    await tester.settleAll();
    expect(clip.text, 'Alfina');
    expect(tester.selected, 'Alfina');
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
  });

  testWidgets('a text that another application has copied meanwhile can be '
      'pasted', (tester) async {
    final clip = await show(tester);
    clip.text = null;
    await tester.selectWordAt(2.5);
    expect(tester.words, ['Cut', 'Copy', 'Select all']);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    clip.text = 'from there';
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.settleAll();
    expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
  });

  testWidgets('in an Input Group they follow the frame of the group', (
    tester,
  ) async {
    tester.clipboard('copied');
    Widget group({required bool invalid}) =>
        page(SizedBox(width: 500, child: _Group(invalid: invalid)));
    await tester.pumpWidget(group(invalid: false));
    await tester.selectWordAt(2.5);
    final start = tester.handles[0].left;
    await tester.pumpWidget(group(invalid: true));
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.handles[0].left, closeTo(start - 6, 0.01));
    expect(tester.handles[0].left, closeTo(tester.letterAt(0).dx - 20, 0.01));
    await tester.settleAll();
    // A press on what stands beside the text there is one elsewhere.
    await tester.tap(find.text('per day'));
    await tester.settleAll();
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
    expect(tester.shown.selection.isCollapsed, isTrue);
  });
}

/// An Input Group as an Input knows it, with a text behind the Input.
class _Group extends StatefulWidget {
  const _Group({required this.invalid});

  final bool invalid;

  @override
  State<_Group> createState() => _GroupState();
}

class _GroupState extends State<_Group> {
  final _input = GroupedInput();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    final look = InputLook(theme.colors, theme.text, theme.iconScale);
    return TextFrame(
      input: _input,
      look: TextFrameLook(
        height: look.controlHeight(),
        padding: EdgeInsets.symmetric(horizontal: look.controlPaddingX()),
        ownWidth: InputLook.ownWidth,
        radius: look.controlRadius(),
        line: look.controlLine,
        lineWidth: look.controlLineWidth,
        lineMotion: InputLook.controlLineMotion,
        ring: look.controlRing,
        ringWidth: look.controlRingWidth(),
        ringGap: look.controlRingGap(),
        ringMotion: InputLook.controlRingMotion,
        opacity: look.controlOpacity,
        xMotion: InputLook.controlXMotion,
      ),
      child: Row(
        children: [
          Expanded(
            child: InputGroupScope(
              input: _input,
              child: PmInput(
                label: 'Name',
                value: name,
                invalid: widget.invalid,
              ),
            ),
          ),
          GestureDetector(
            onTap: _input.takeCaret,
            child: const Text('per day'),
          ),
        ],
      ),
    );
  }
}
