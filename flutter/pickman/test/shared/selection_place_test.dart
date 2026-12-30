// Where the handles and the toolbar of a text field stand while the text, the page and the application around
// them change, and what a panel around the field makes of a press on them.

import 'dart:async';

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../popover/application.dart' as popover;
import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
  group('several lines', _lines);
  group('in an Input Group', _inGroup);
  testWidgets(
    'a screen reader on an Input below an open panel closes that '
    'first',
    _belowPanel,
  );
}

/// The two drops of a selection whose ends stand above [start] and [end], up to rounding.
Matcher _drops(Offset start, Offset end) => pairwiseCompare<Rect, Rect>(
  [
    start - const Offset(drop, 0) & const Size.square(drop),
    end & const Size.square(drop),
  ],
  (one, other) =>
      (one.topLeft - other.topLeft).distance < 0.01 &&
      (one.bottomRight - other.bottomRight).distance < 0.01,
  'is where',
);

void _both(Make make) {
  Widget field({
    String start = name,
    bool readOnly = false,
    bool invalid = false,
    bool disabled = false,
    Key? key,
    String label = 'Name',
  }) => SizedBox(
    width: 500,
    child: Writing(
      (value, onValueChange) => make(
        label: label,
        value: value,
        onValueChange: onValueChange,
        readOnly: readOnly,
        invalid: invalid,
        disabled: disabled,
      ),
      key: key,
      start: start,
    ),
  );

  void expectTools(WidgetTester tester, int from, int to, {String? reason}) {
    final letters = tester.letters(from, to);
    expect(
      tester.handles,
      _drops(letters.bottomLeft, letters.bottomRight),
      reason: reason,
    );
    expect(tester.toolbar, isNotNull, reason: reason);
    expect(
      tester.toolbar!.bottom,
      closeTo(letters.top - gap, 0.01),
      reason: reason,
    );
  }

  void expectNone(WidgetTester tester, {String? reason}) {
    expect(tester.handles, isEmpty, reason: reason);
    expect(tester.toolbar, isNull, reason: reason);
  }

  testWidgets(
    'the toolbar stands below the drops where there is no room above',
    (tester) async {
      tester.clipboard('copied');
      await tester.pumpWidget(
        page(Align(alignment: Alignment.topLeft, child: field())),
      );
      await tester.selectWordAt(2.5);
      expect(tester.toolbar!.top, tester.letters(0, 6).bottom + drop + gap);
      expect(tester.toolbar!.left, 8, reason: 'its distance to the window');
      await tester.choose('Select all');
      expect(tester.selected, name);
    },
  );

  testWidgets('a safe area counts as no room', (tester) async {
    tester.clipboard('copied');
    tester.view.viewPadding = const FakeViewPadding(top: 80 * 3);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      page(
        Align(
          alignment: Alignment.topLeft,
          child: Padding(
            padding: const EdgeInsets.only(top: 100),
            child: field(),
          ),
        ),
      ),
    );
    await tester.selectWordAt(2.5);
    expect(tester.toolbar!.top, tester.letters(0, 6).bottom + drop + gap);
  });

  testWidgets('with a keyboard over the field, the toolbar stays above it', (
    tester,
  ) async {
    tester.clipboard('copied');
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      page(Align(alignment: Alignment.bottomCenter, child: field())),
    );
    await tester.selectWordAt(2.5);
    expectTools(tester, 0, 6);
    tester.view.viewInsets = const FakeViewPadding(bottom: 200 * 3);
    await tester.pump();
    await tester.pump();
    expect(tester.toolbar!.bottom, 600 - 200 - 8);
    tester.view.viewInsets = FakeViewPadding.zero;
    await tester.settleAll();
    expectTools(tester, 0, 6);
  });

  testWidgets('they are away while the page scrolls the field out of view, and '
      'back with it', (tester) async {
    tester.clipboard('copied');
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await tester.pumpWidget(
      page(
        ListView(
          controller: scroll,
          children: [
            const SizedBox(height: 300),
            Center(child: field()),
            const SizedBox(height: 2000),
          ],
        ),
      ),
    );
    await tester.selectWordAt(2.5);
    expectTools(tester, 0, 6);

    final finger = await tester.startGesture(const Offset(400, 550));
    await finger.moveBy(const Offset(0, -30));
    await finger.moveBy(const Offset(0, -20));
    await tester.pump();
    expect(scroll.offset, greaterThan(0));
    expect(tester.toolbar, isNull, reason: 'while it scrolls');
    expect(tester.handles.first.top, tester.letters(0, 6).bottom);
    await finger.up();
    await tester.settleAll();
    expectTools(tester, 0, 6, reason: 'when it has ended');

    scroll.jumpTo(345);
    await tester.pump();
    await tester.pump();
    expectNone(tester, reason: 'out of view');
    scroll.jumpTo(100);
    await tester.pump();
    await tester.pump();
    expectTools(tester, 0, 6, reason: 'in view again');
    expect(tester.selected, 'Alfina');
  });

  testWidgets('a finger that moves over the page and back is no tap', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    final finger = await tester.startGesture(const Offset(400, 550));
    await finger.moveBy(const Offset(0, -60));
    await finger.moveBy(const Offset(0, 60));
    await finger.up();
    await tester.settleAll();
    expectTools(tester, 0, 6);
  });

  testWidgets('they follow the text while an error moves it sideways', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    final start = tester.letterAt(0).dx;
    await tester.pumpWidget(page(field(invalid: true)));
    final places = <double>[];
    for (var time = 0; time < 450; time += 25) {
      await tester.pump(const Duration(milliseconds: 25));
      places.add(tester.letterAt(0).dx - start);
      expectTools(tester, 0, 6, reason: 'at $time');
    }
    expect(places, contains(-6));
    expect(places.last, 0);
  });

  testWidgets('a text of the application keeps them at its letters', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(9.5);
    tester.writing.set('$name and more');
    await tester.settleAll();
    expectTools(tester, 7, 21);
    tester.writing.set('Alfina K');
    await tester.settleAll();
    expectTools(tester, 7, 8);
    expect(tester.writing.told, isEmpty);
    // Shorter than the selection: only a caret is left.
    tester.writing.set('Alf');
    await tester.settleAll();
    expectNone(tester);
  });

  testWidgets('a text of the application under a finger that drags a handle', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    var finger = await tester.grab(1);
    await finger.moveBy(const Offset(2 * letter, 0));
    await tester.pump();
    tester.writing.set('Another text of the page');
    await tester.pump();
    await finger.moveBy(const Offset(letter, 0));
    await tester.pump();
    expect(tester.selected, 'Another t');
    await finger.up();
    await tester.settleAll();
    expectTools(tester, 0, 9);

    finger = await tester.grab(1);
    await finger.moveBy(const Offset(letter, 0));
    tester.writing.set('');
    await tester.pump();
    await finger.moveBy(const Offset(letter, 0));
    await finger.up();
    await tester.settleAll();
    expectNone(tester);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a field that becomes read only keeps only what can act', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    await tester.pumpWidget(page(field(readOnly: true)));
    expect(tester.words, ['Copy', 'Select all'], reason: 'in the same frame');
    await tester.settleAll();
    expectTools(tester, 0, 6);
    final finger = await tester.grab(1);
    await tester.pumpWidget(page(field()));
    await finger.moveBy(const Offset(-letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'Alfin');
    expect(tester.writing.told, isEmpty);
  });

  testWidgets('of two fields only the one that was touched last has them', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            field(key: const ValueKey('one')),
            const SizedBox(height: 100),
            field(key: const ValueKey('two'), label: 'Other'),
          ],
        ),
      ),
    );
    Offset firstLetterOf(int index) =>
        tester.getTopLeft(find.byType(EditableText).at(index)) +
        const Offset(2.5 * letter, line / 2);
    await tester.longPressAt(firstLetterOf(0));
    await tester.settleAll();
    expect(tester.handles, hasLength(2));
    expect(tester.handles[0].top, firstLetterOf(0).dy + line / 2);
    await tester.longPressAt(firstLetterOf(1));
    await tester.settleAll();
    expect(tester.handles, hasLength(2));
    expect(tester.handles[0].top, firstLetterOf(1).dy + line / 2);
    expect(part('toolbar'), findsOneWidget);
    await tester.tapAt(firstLetterOf(0));
    await tester.settleAll();
    expectNone(tester);
  });

  testWidgets('they follow another window, text size and mode', (tester) async {
    tester.clipboard('copied');
    sizeWindow(tester, const Size(800, 600));
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);

    tester.view.physicalSize = const Size(600, 800);
    await tester.pump();
    await tester.pump();
    expectTools(tester, 0, 6, reason: 'turned');

    tester.platformDispatcher.textScaleFactorTestValue = 2;
    await tester.pump();
    await tester.pump();
    final [_, end] = tester.handles;
    final text = tester.getTopLeft(find.byType(EditableText));
    expect(end.topLeft, text + const Offset(6 * 2 * letter, 2 * line));
    expect(tester.toolbar!.bottom, text.dy - gap);
    expect(
      tester.getSize(word('Cut')).height,
      greaterThan(line),
      reason: 'its words grow',
    );
    tester.platformDispatcher.textScaleFactorTestValue = 1;

    await tester.pumpWidget(page(field(), mode: PmMode.dark));
    await tester.settleAll();
    expectTools(tester, 0, 6);
    final shown = await shownBy(tester);
    expect(shown.at(tester.handles.last.center), PmColors.dark.primaryOutline);
    expect(
      shown.at(tester.toolbar!.centerLeft + const Offset(4, 0)),
      PmColors.dark.background,
    );
  });

  testWidgets('a detector around the whole application gets neither the press '
      'on a handle nor that on the toolbar', (tester) async {
    tester.clipboard('copied');
    var taps = 0;
    await tester.pumpWidget(
      GestureDetector(
        onTap: () {
          taps++;
          FocusManager.instance.primaryFocus?.unfocus();
        },
        child: page(field()),
      ),
    );
    await tester.selectWordAt(2.5);
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(letter, 0));
    await tester.pump();
    expect(tester.selected, 'Alfina ', reason: 'with the first letter');
    await finger.up();
    await tester.settleAll();
    await tester.choose('Select all');
    expect(tester.selected, name);
    // The text gets a tap on a handle, and the detector still none.
    await tester.tapAt(tester.handles[0].center);
    await tester.settleAll();
    expect(tester.shown.selection.isCollapsed, isTrue);
    expect(taps, 0);
  });

  testWidgets('at rest they ask for no frame, and leave nothing behind', (
    tester,
  ) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(const SizedBox()));
    await tester.settleAll();
    final before = tester.binding.transientCallbackCount;
    int inOverlay() {
      final overlay = tester.renderObject(find.byType(Overlay));
      var children = 0;
      overlay.visitChildren((_) => children++);
      return children;
    }

    final empty = inOverlay();
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expectTools(tester, 0, 6);
    expect(tester.binding.hasScheduledFrame, isFalse);
    expect(inOverlay(), empty + 1);
    await tester.tapAt(const Offset(20, 580));
    await tester.settleAll();
    expect(inOverlay(), empty);
    await tester.selectWordAt(2.5);
    await tester.pumpWidget(page(const SizedBox()));
    await tester.settleAll();
    expect(inOverlay(), empty);
    expect(tester.binding.transientCallbackCount, before);
    // Nobody is left to hear these.
    await tester.tapAt(const Offset(20, 580));
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.settleAll();
    expect(tester.takeException(), isNull);
  });

  group('a screen reader', () {
    testWidgets('finds the buttons by their words, and no handle', (
      tester,
    ) async {
      final clip = tester.clipboard('copied');
      await tester.pumpWidget(page(field()));
      final before = allAnnounced(tester).length;
      await tester.selectWordAt(2.5);
      expect(tester.handles, hasLength(2));
      for (final word in ['Cut', 'Copy', 'Paste', 'Select all']) {
        final button = announcedAs(tester, word);
        expect(button.flagsCollection.isButton, isTrue);
        expect(button.hasAction(SemanticsAction.tap), isTrue);
      }
      // The four buttons, and the row that scrolls.
      expect(allAnnounced(tester).length, lessThanOrEqualTo(before + 6));
      final copy = tester.getSemantics(word('Copy'));
      tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
        copy.id,
        SemanticsAction.tap,
      );
      await tester.settleAll();
      expect(clip.text, 'Alfina');
    });

    testWidgets('cuts, copies and pastes in the field itself', (tester) async {
      final clip = tester.clipboard('copied');
      await tester.pumpWidget(page(field()));
      SemanticsData text() => announcedAs(tester, 'Name');
      const cut = SemanticsAction.cut;
      const copy = SemanticsAction.copy;
      const paste = SemanticsAction.paste;
      Set<SemanticsAction> actions() => {
        for (final action in [cut, copy, paste])
          if (text().hasAction(action)) action,
      };
      expect(actions(), isEmpty, reason: 'without the focus');
      await tester.selectWordAt(2.5);
      await tester.tapAt(const Offset(20, 580));
      await tester.settleAll();
      expect(actions(), {cut, copy, paste});
      final node = tester.getSemantics(find.byType(EditableText));
      final owner = tester.binding.renderViews.single.owner!.semanticsOwner!;
      owner.performAction(node.id, copy);
      await tester.settleAll();
      expect(clip.text, 'Alfina');
      await tester.selectWordAt(9.5);
      owner.performAction(node.id, paste);
      await tester.settleAll();
      expect(tester.writing.told, ['Alfina Alfina']);
    });
  });

  group('in a Popover', () {
    Future<popover.SettingState> open(WidgetTester tester) async {
      tester.clipboard('copied');
      await tester.pumpWidget(
        popover.page(
          popover.at(
            100,
            200,
            popover.Setting(
              open: true,
              content: SizedBox(
                width: 300,
                child: Writing(
                  (value, onValueChange) => make(
                    label: 'Name',
                    value: value,
                    onValueChange: onValueChange,
                  ),
                  start: 'one two',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return tester.state(find.byType(popover.Setting));
    }

    testWidgets('no press on them closes it or takes the focus', (
      tester,
    ) async {
      final setting = await open(tester);
      await tester.selectWordAt(1.5);
      expectTools(tester, 0, 3);
      final focus = tester.editable.widget.focusNode;
      // The drop, and the room around it, also where that lies outside of the panel.
      for (final beside in [
        Offset.zero,
        const Offset(20, 20),
        const Offset(20, -20),
      ]) {
        final finger = await tester.grab(1, beside: beside);
        await finger.moveBy(const Offset(4 * letter, 0));
        await finger.up();
        await tester.settleAll();
        expect(tester.selected, 'one two');
        final back = await tester.grab(1, beside: beside);
        await back.moveBy(const Offset(-4 * letter, 0));
        await back.up();
        await tester.settleAll();
        expect(tester.selected, 'one');
      }
      // The text gets a tap on the drop.
      await tester.tapAt(tester.handles[0].center);
      await tester.settleAll();
      expectNone(tester);
      expect(focus.hasPrimaryFocus, isTrue);
      expect(setting.told, isEmpty);
      await tester.selectWordAt(1.5);
      await tester.tapAt(tester.toolbar!.topLeft + const Offset(20, 3));
      await tester.settleAll();
      expectTools(tester, 0, 3);
      await tester.choose('Select all');
      await tester.choose('Cut');
      expect(tester.writing.told, ['']);
      expect(focus.hasPrimaryFocus, isTrue);
      expect(setting.told, isEmpty);
      expect(setting.open, isTrue);
    });

    testWidgets('a screen reader presses a button of the toolbar', (
      tester,
    ) async {
      final setting = await open(tester);
      await tester.selectWordAt(1.5);
      final node = tester.getSemantics(word('Select all'));
      tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
        node.id,
        SemanticsAction.tap,
      );
      await tester.settleAll();
      expect(tester.selected, 'one two');
      expect(setting.told, isEmpty);
    });

    testWidgets('Escape takes them away first, and then closes it', (
      tester,
    ) async {
      final setting = await open(tester);
      await tester.selectWordAt(1.5);
      expectTools(tester, 0, 3);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
      await tester.sendKeyRepeatEvent(LogicalKeyboardKey.escape);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);
      await tester.settleAll();
      expectNone(tester);
      expect(tester.selected, 'one');
      expect(setting.told, isEmpty);
      await popover.pressEscape(tester);
      await tester.settleAll();
      expect(setting.told, [false]);
    });

    testWidgets('Escape goes to a word in composition before both', (
      tester,
    ) async {
      final setting = await open(tester);
      await tester.tapAt(tester.letterAt(7.5));
      await tester.settleAll();
      const composing = TextRange(start: 0, end: 2);
      await tester.write('かな', composing: composing);
      await tester.tapAt(tester.letterAt(5));
      await tester.settleAll();
      expect(tester.toolbar, isNotNull);
      expect(tester.shown.composing, composing);
      expect(await tester.sendKeyEvent(LogicalKeyboardKey.escape), isFalse);
      await tester.settleAll();
      expect(tester.toolbar, isNotNull);
      expect(setting.told, isEmpty);
      // The input method has finished the word.
      await tester.write('かな');
      expect(tester.toolbar, isNotNull);
      await popover.pressEscape(tester);
      await tester.settleAll();
      expect(tester.toolbar, isNull);
      expect(setting.told, isEmpty);
    });

    testWidgets('they go with it, also under a finger', (tester) async {
      final setting = await open(tester);
      await tester.selectWordAt(1.5);
      final finger = await tester.grab(1);
      await finger.moveBy(const Offset(letter, 0));
      setting.set(open: false);
      await tester.pump();
      await tester.pump();
      expectNone(tester);
      await finger.moveBy(const Offset(letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(find.byType(EditableText), findsNothing);
      expectNone(tester);
      expect(tester.takeException(), isNull);
    });
  });

  testWidgets('in a dialog of the application a held Escape takes only them '
      'away', (tester) async {
    tester.clipboard('copied');
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const SizedBox(), navigator: navigator),
    );
    unawaited(
      navigator.currentState!.push(
        RawDialogRoute<void>(
          barrierLabel: 'Close',
          pageBuilder: (_, _, _) => Center(child: field()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.selectWordAt(2.5);
    expectTools(tester, 0, 6);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
    await tester.sendKeyRepeatEvent(LogicalKeyboardKey.escape);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);
    await tester.settleAll();
    expectNone(tester);
    expect(find.byType(EditableText), findsOneWidget);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.settleAll();
    expect(find.byType(EditableText), findsNothing);
  });

  testWidgets('a paste that the system answers late does nothing once the user '
      'has left', (tester) async {
    for (final leaves in ['the focus', 'the page']) {
      final clip = tester.clipboard('copied');
      await tester.pumpWidget(page(field(key: ValueKey(leaves))));
      final writing = tester.writing;
      await tester.selectWordAt(2.5);
      clip.gives = Completer();
      await tester.choose('Paste');
      expectNone(tester, reason: 'at once');
      leaves == 'the focus'
          ? FocusManager.instance.primaryFocus!.unfocus()
          : await tester.pumpWidget(page(const SizedBox()));
      await tester.settleAll();
      clip.gives!.complete();
      await tester.settleAll();
      expect(writing.told, isEmpty, reason: 'without $leaves');
      expect(tester.takeException(), isNull);
      expect(tester.testTextInput.isVisible, isFalse);
    }
  });
}

void _inGroup() {
  final presses = <String>[];
  setUp(presses.clear);

  Future<Clip> show(WidgetTester tester, {bool invalid = false}) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        SizedBox(
          width: 500,
          child: PmInputGroup(
            start: r'$',
            end: 'per day',
            startIcon: const BoxIcon(),
            endButtons: [
              PmButton(
                label: 'Replace',
                size: PmButtonSize.sm,
                onPress: () => presses.add('Replace'),
              ),
            ],
            input: Writing(
              (value, onValueChange) => PmInput(
                label: 'Limit',
                value: value,
                invalid: invalid,
                onValueChange: onValueChange,
              ),
              start: 'one two',
            ),
          ),
        ),
      ),
    );
    return clip;
  }

  void expectTools(WidgetTester tester) {
    final letters = tester.letters(0, 3);
    expect(tester.handles, _drops(letters.bottomLeft, letters.bottomRight));
    expect(tester.toolbar!.bottom, closeTo(letters.top - gap, 0.01));
  }

  void expectNone(WidgetTester tester, {String? reason}) {
    expect(tester.handles, isEmpty, reason: reason);
    expect(tester.toolbar, isNull, reason: reason);
  }

  testWidgets('a long press brings them, and the group cuts nothing off', (
    tester,
  ) async {
    final clip = await show(tester);
    await tester.selectWordAt(1.5);
    expect(tester.selected, 'one');
    expectTools(tester);
    final frame = tester.getRect(find.byType(PmInputGroup));
    final toolbar = tester.toolbar!;
    expect(toolbar.top, lessThan(frame.top));
    expect(toolbar.height, 64);
    final shown = await shownBy(tester);
    final line_ = isSameColorAs(
      Color.alphaBlend(light.border, light.background),
      threshold: 2 / 255,
    );
    // Its line is whole above the frame of the group, and over it.
    for (final x in [toolbar.left + 40, toolbar.center.dx]) {
      for (final y in [toolbar.top + 0.5, toolbar.bottom - 0.5]) {
        expect(shown.at(Offset(x, y)), line_, reason: 'at $x, $y');
      }
    }
    await tester.choose('Copy');
    expect(clip.text, 'one');
    expect(presses, isEmpty);
  });

  for (final (what, find_) in [
    ('text', () => find.text('per day')),
    ('icon', () => find.byType(BoxIcon)),
  ]) {
    testWidgets('a press on its $what gives the Input the focus and brings '
        'none', (tester) async {
      await show(tester);
      Future<void> press() async {
        await tester.tapAt(tester.getCenter(find_()));
        await tester.settleAll();
      }

      await press();
      expect(tester.editable.widget.focusNode.hasPrimaryFocus, isTrue);
      expectNone(tester, reason: 'without the focus before');
      // Not even where the caret stands already.
      await press();
      expectNone(tester, reason: 'with the focus');
      await tester.selectWordAt(1.5);
      expectTools(tester);
      await press();
      expectNone(tester, reason: 'it takes them away');
      expect(tester.shown.selection.isCollapsed, isTrue);
      expect(tester.editable.widget.focusNode.hasPrimaryFocus, isTrue);
    });
  }

  testWidgets('a press on its Button takes them away and fires once', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(1.5);
    expectTools(tester);
    final button = tester.getCenter(find.text('Replace'));
    // One that ends outside of the Button is none (F19), and has scrolled no page either.
    final finger = await tester.startGesture(button);
    await finger.moveBy(const Offset(0, 150));
    await finger.up();
    await tester.settleAll();
    expect(presses, isEmpty);
    expectTools(tester);
    await tester.tapAt(button);
    await tester.settleAll();
    expect(presses, ['Replace']);
    expectNone(tester);
  });

  testWidgets('they follow its frame while an error moves that', (
    tester,
  ) async {
    await show(tester);
    await tester.selectWordAt(1.5);
    final start = tester.handles[0].left;
    await show(tester, invalid: true);
    await tester.pump(const Duration(milliseconds: 75));
    expect(tester.handles[0].left, closeTo(start - 6, 0.01));
    expectTools(tester);
    await tester.settleAll();
  });
}

Future<void> _belowPanel(WidgetTester tester) async {
  tester.clipboard('copied');
  await tester.pumpWidget(
    popover.page(
      popover.at(
        100,
        200,
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 400,
              child: Writing(
                (value, onValueChange) => PmInput(
                  label: 'Name',
                  value: value,
                  onValueChange: onValueChange,
                ),
                start: name,
              ),
            ),
            const popover.Setting(),
          ],
        ),
      ),
    ),
  );
  await tester.selectWordAt(2.5);
  expect(tester.handles, hasLength(2));
  final setting = tester.state<popover.SettingState>(
    find.byType(popover.Setting),
  )..set(open: true);
  await tester.pumpAndSettle();
  // The panel has the focus now, so the field has no tools any more.
  expect(tester.handles, isEmpty);
  expect(tester.toolbar, isNull);

  Future<void> pressByScreenReader() async {
    final field = tester.getSemantics(find.byType(EditableText));
    tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
      field.id,
      SemanticsAction.tap,
    );
    await tester.settleAll();
  }

  await pressByScreenReader();
  expect(setting.told, [false]);
  expect(tester.editable.widget.focusNode.hasFocus, isFalse);
  expect(tester.handles, isEmpty);
  expect(tester.toolbar, isNull);
  await pressByScreenReader();
  expect(tester.editable.widget.focusNode.hasFocus, isTrue);
  expect(setting.told, [false]);
}

void _lines() {
  const text = 'one two\nthree four\nfive';

  Widget notes({String start = text, double width = 500}) => SizedBox(
    width: width,
    child: Writing(
      (value, onValueChange) => PmTextarea(
        label: 'Notes',
        value: value,
        onValueChange: onValueChange,
        maxRows: 4,
      ),
      start: start,
    ),
  );

  /// The point below the letters of a line, behind so many of them.
  Offset below(WidgetTester tester, int row, int index) =>
      tester.letterAt(index.toDouble()) + Offset(0, row * line + line / 2);

  testWidgets('have a handle on the first and one on the last', (tester) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(notes()));
    await tester.selectWordAt(5.5);
    expect(tester.selected, 'two');
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(-letter, line));
    await tester.pump();
    expect(tester.selected, 'two\nthree ');
    await finger.moveBy(const Offset(-4 * letter, line));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'two\nthree four\nfi');
    expect(tester.handles, _drops(below(tester, 0, 4), below(tester, 2, 2)));
    expect(tester.toolbar!.bottom, below(tester, 0, 0).dy - line - gap);
  });

  testWidgets(
    'a handle stays in its line until the finger has gone a whole one',
    (tester) async {
      tester.clipboard('copied');
      await tester.pumpWidget(page(notes()));
      await tester.longPressAt(below(tester, 1, 2) - const Offset(0, 10));
      await tester.settleAll();
      expect(tester.selected, 'three');
      final finger = await tester.grab(1);
      for (final (dy, selected) in [
        (15.0, 'three '),
        (-30.0, 'three f'),
        (15.0, 'three fo'),
      ]) {
        await finger.moveBy(Offset(letter, dy));
        await tester.pump();
        expect(tester.selected, selected);
      }
      await finger.up();
    },
  );

  testWidgets('let the handles go past each other', (tester) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(notes()));
    await tester.selectWordAt(5.5);
    var finger = await tester.grab(0);
    await finger.moveBy(const Offset(0, line));
    await tester.pump();
    await finger.moveBy(const Offset(letter, line));
    await finger.up();
    await tester.settleAll();
    // From the end of "two", which stays, to a point after the end of the text.
    expect(tester.selected, '\nthree four\nfive');
    finger = await tester.grab(1);
    await finger.moveBy(const Offset(0, -line));
    await finger.moveBy(const Offset(-letter, -line));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'one two'.substring(3, 7));
  });

  testWidgets('from right to left hang their drops outside', (tester) async {
    tester.clipboard('copied');
    const hebrew = 'אחת שתים\nשלוש';
    await tester.pumpWidget(
      page(
        Directionality(
          textDirection: TextDirection.rtl,
          child: notes(start: hebrew),
        ),
      ),
    );
    final edge = tester.getTopRight(find.byType(EditableText));
    await tester.longPressAt(edge + const Offset(-1.5 * letter, line / 2));
    await tester.settleAll();
    expect(tester.selected, 'אחת');
    var finger = await tester.grab(1);
    await finger.moveBy(const Offset(0, line));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'אחת שתים\nשלו');
    final [start, end] = tester.handles;
    expect(start.left, closeTo(edge.dx, 3.1));
    expect(start.top, edge.dy + line);
    expect(start.left - end.right, 3 * letter);
    expect(end.top, edge.dy + 2 * line);
    finger = await tester.grab(0);
    await finger.moveBy(const Offset(-4 * letter, line));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'ש', reason: 'past the other one');
  });

  testWidgets('a scroll in the text takes them out of view and back', (
    tester,
  ) async {
    tester.clipboard('copied');
    final rows = [for (var row = 0; row < 12; row++) 'row $row'].join('\n');
    await tester.pumpWidget(page(notes(start: rows)));
    await tester.longPressAt(below(tester, 1, 1) - const Offset(0, 10));
    await tester.settleAll();
    expect(tester.selected, 'row');
    expect(tester.handles, hasLength(2));
    final text = tester.editable.renderEditable;
    final finger = await tester.startGesture(below(tester, 2, 10));
    await finger.moveBy(const Offset(0, -19));
    await finger.moveBy(const Offset(0, -6));
    await tester.pump();
    expect(text.offset.pixels, greaterThan(0));
    expect(tester.toolbar, isNull, reason: 'while it scrolls');
    expect(tester.handles, hasLength(2));
    await finger.moveBy(const Offset(0, -80));
    await tester.pump();
    await tester.pump();
    expect(tester.handles, isEmpty, reason: 'out of view');
    await tester.pump(const Duration(seconds: 1));
    await finger.up();
    await tester.settleAll();
    expect(tester.toolbar, isNull);
    expect(tester.handles, isEmpty);
    await tester.drag(find.byType(EditableText), const Offset(0, 300));
    await tester.settleAll();
    expect(text.offset.pixels, 0);
    expect(tester.selected, 'row');
    expect(tester.handles, _drops(below(tester, 1, 0), below(tester, 1, 3)));
    expect(tester.toolbar!.bottom, below(tester, 0, 0).dy - gap);
  });

  testWidgets('of which only a piece is in view have the toolbar at that', (
    tester,
  ) async {
    tester.clipboard('copied');
    final rows = [for (var row = 0; row < 12; row++) 'row $row'].join('\n');
    await tester.pumpWidget(page(notes(start: rows)));
    await tester.selectWordAt(1.5);
    await tester.choose('Select all');
    await tester.drag(find.byType(EditableText), const Offset(0, 100));
    await tester.settleAll();
    expect(
      tester.editable.renderEditable.offset.pixels,
      inExclusiveRange(1, 160),
    );
    expect(tester.handles, isEmpty, reason: 'both ends are cut off');
    final seen = tester.getRect(find.byType(EditableText));
    expect(tester.toolbar!.bottom, seen.top - gap);
    expect(tester.words, ['Cut', 'Copy', 'Paste']);
  });

  testWidgets('that fill the window have the toolbar on them', (tester) async {
    sizeWindow(tester, const Size(360, 240));
    final clip = tester.clipboard('copied');
    final rows = [for (var row = 0; row < 30; row++) 'row $row'].join('\n');
    await tester.pumpWidget(
      page(
        SingleChildScrollView(
          child: Writing(
            (value, onValueChange) => PmTextarea(
              label: 'Notes',
              value: value,
              onValueChange: onValueChange,
              maxRows: 40,
            ),
            start: rows,
          ),
        ),
      ),
    );
    await tester.selectWordAt(1.5);
    await tester.choose('Select all');
    final page_ = Scrollable.of(tester.element(find.byType(PmTextarea)));
    page_.position.jumpTo(200);
    await tester.settleAll();
    final toolbar = tester.toolbar!;
    expect(toolbar.top, 8);
    expect(toolbar.left, greaterThanOrEqualTo(8));
    expect(toolbar.right, lessThanOrEqualTo(352));
    await tester.choose('Copy');
    expect(clip.text, rows);
  });
}
