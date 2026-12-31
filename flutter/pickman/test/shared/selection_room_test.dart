// The press areas of the handles and the place of the toolbar where there is little room, and what of a selection
// the two of them stand at.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
  group('PmTextarea, several lines', _lines);
}

const _area = Size(48, 48);

/// Each handle has all of its press area in the window: around its drop, and beside the other one and the toolbar.
void _expectWholeAreas(WidgetTester tester) {
  final window =
      Offset.zero & (tester.view.physicalSize / tester.view.devicePixelRatio);
  final [start, end] = tester.handles;
  final reach = [tester.reachOf(isStart: true), tester.reachOf(isStart: false)];
  for (final (index, drop) in [start, end].indexed) {
    final area = reach[index];
    expect(area.size, _area, reason: 'the size at handle $index');
    final seen = drop.intersect(window);
    // Up to a point of the search.
    expect(area.inflate(2).expandToInclude(seen), area.inflate(2));
  }
  if (tester.toolbar case final toolbar?) {
    for (final drop in [start, end]) {
      expect(toolbar.overlaps(drop), isFalse, reason: 'the toolbar on a drop');
    }
  }
}

void _both(Make make) {
  Widget field({String start = name}) => SizedBox(
    width: 500,
    child: Writing(
      (value, onValueChange) =>
          make(label: 'Name', value: value, onValueChange: onValueChange),
      start: start,
    ),
  );

  Future<void> show(
    WidgetTester tester,
    Widget child, {
    Size window = const Size(800, 600),
  }) async {
    sizeWindow(tester, window);
    tester.clipboard('copied');
    await tester.pumpWidget(page(child));
  }

  group('each handle has 48 by 48', () {
    testWidgets('in the middle of the window', (tester) async {
      await show(tester, field());
      await tester.selectWordAt(2.5);
      _expectWholeAreas(tester);
      for (final (index, isStart) in [true, false].indexed) {
        final reach = tester.reachOf(isStart: isStart);
        final drop = tester.handles[index];
        expect((reach.center - drop.center).distance, lessThan(2));
      }
    });

    testWidgets('above a toolbar', (tester) async {
      await show(tester, Align(alignment: Alignment.topLeft, child: field()));
      await tester.selectWordAt(9.5);
      expect(tester.toolbar!.top, tester.handles[0].bottom + gap);
      _expectWholeAreas(tester);
      final finger = await tester.startGesture(
        tester.reachOf(isStart: true).bottomCenter - const Offset(0, 1),
      );
      await finger.moveBy(const Offset(2 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, name.substring(9));
    });

    testWidgets('after the top of the line has scrolled out of view', (
      tester,
    ) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await show(
        tester,
        ListView(
          controller: scroll,
          children: [field(), const SizedBox(height: 800)],
        ),
        window: const Size(380, 470),
      );
      await tester.selectWordAt(2.5);
      scroll.jumpTo(20);
      await tester.settleAll();
      expect(tester.selected, 'Alfina');
      expect(tester.toolbar!.top, 48);
      _expectWholeAreas(tester);
    });

    testWidgets('in a low window with just enough room below', (tester) async {
      // Scrolled up a little. The drops end before 48, which is the last place the toolbar can start.
      await show(
        tester,
        Stack(
          fit: StackFit.expand,
          children: [Positioned(left: 0, right: 0, top: -11, child: field())],
        ),
        window: const Size(336, 120),
      );
      await tester.selectWordAt(2.5);
      expect(tester.selected, 'Alfina');
      expect(tester.toolbar!.top, 48);
      _expectWholeAreas(tester);
    });

    for (final direction in TextDirection.values) {
      testWidgets('at the edge of the window where the text starts, '
          '${direction.name}', (tester) async {
        final isLeft = direction == TextDirection.ltr;
        await show(
          tester,
          Directionality(
            textDirection: direction,
            child: Align(
              alignment: AlignmentDirectional.centerStart,
              child: field(start: isLeft ? name : 'שלום עולם'),
            ),
          ),
        );
        final text = tester.getRect(find.byType(EditableText));
        await tester.longPressAt(
          Offset(
            isLeft ? text.left + 2.5 * letter : text.right - 2.5 * letter,
            text.top + line / 2,
          ),
        );
        await tester.settleAll();
        final drop = tester.handles[0];
        expect(isLeft ? drop.left : 800 - drop.right, lessThan(0));
        _expectWholeAreas(tester);
        expect(tester.toolbar, isNotNull);
      });
    }

    testWidgets('at a word of one letter', (tester) async {
      await show(tester, field(start: 'a b c'));
      await tester.selectWordAt(2.5);
      expect(tester.selected, 'b');
      _expectWholeAreas(tester);
    });
  });

  testWidgets('a letter at the very edge leaves each handle the side of its '
      'drop', (tester) async {
    await show(
      tester,
      Align(
        alignment: Alignment.centerLeft,
        child: field(start: 'a b c'),
      ),
    );
    await tester.selectWordAt(0.5);
    expect(tester.selected, 'a');
    // Both cannot have 48 there: the first drop ends at 16, and the other one begins at 30.
    final starts = tester.reachOf(isStart: true, isWhole: false);
    final ends = tester.reachOf(isStart: false);
    expect(ends.size, _area);
    expect(starts.left, 0);
    expect(starts.right, greaterThan(16));
    expect(starts.height, 48);
    final finger = await tester.grab(0, beside: const Offset(12, 0));
    await finger.moveBy(const Offset(4 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, ' b ');
  });

  group('in a CompositedTransformFollower', () {
    Widget following(double top) {
      final link = _link;
      return Stack(
        fit: StackFit.expand,
        children: [
          Positioned(
            left: 100,
            top: top,
            child: CompositedTransformTarget(
              link: link,
              child: const SizedBox(width: 500, height: 50),
            ),
          ),
          Align(
            alignment: Alignment.topLeft,
            child: CompositedTransformFollower(link: link, child: field()),
          ),
        ],
      );
    }

    testWidgets('they stand at the text, and go with it', (tester) async {
      await show(tester, following(200));
      await tester.selectWordAt(2.5);
      void expectTools() {
        final letters = tester.letters(0, 6);
        expect(tester.handles[0].topRight, letters.bottomLeft);
        expect(tester.handles[1].topLeft, letters.bottomRight);
        expect(tester.toolbar!.bottom, letters.top - gap);
      }

      expectTools();
      final before = tester.handles[0];
      await tester.pumpWidget(page(following(300)));
      await tester.settleAll();
      expect(tester.handles[0].top, before.top + 100);
      expectTools();
      final finger = await tester.grab(1);
      await finger.moveBy(const Offset(-2 * letter, 0));
      await finger.up();
      await tester.settleAll();
      expect(tester.selected, 'Alfi');
      await tester.choose('Cut');
      expect(tester.writing.told, ['na Kusumawardhani']);
      expect(tester.takeException(), isNull);
      await tester.pump();
      expect(tester.binding.hasScheduledFrame, isFalse);
    });
  });

  testWidgets('they go with a field that something moves without a new layout '
      'or a new drawing', (tester) async {
    final by = ValueNotifier(0.0);
    addTearDown(by.dispose);
    await show(
      tester,
      RepaintBoundary(
        child: ValueListenableBuilder(
          valueListenable: by,
          child: RepaintBoundary(child: field()),
          builder: (_, value, child) =>
              Transform.translate(offset: Offset(0, value), child: child),
        ),
      ),
    );
    await tester.selectWordAt(2.5);
    final before = tester.handles[0];
    by.value = 80;
    await tester.pump();
    expect(tester.handles[0].top, before.top + 80, reason: 'in one frame');
  });
}

final _link = LayerLink();

void _lines() {
  Future<void> show(
    WidgetTester tester,
    String start, {
    Size window = const Size(800, 600),
    EdgeInsets around = EdgeInsets.zero,
    int maxRows = 8,
  }) async {
    sizeWindow(tester, window);
    tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        Align(
          alignment: Alignment.topLeft,
          child: Padding(
            padding: around,
            child: Writing(
              (value, onValueChange) => PmTextarea(
                label: 'Notes',
                value: value,
                onValueChange: onValueChange,
                maxRows: maxRows,
              ),
              start: start,
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('a selection over all of a low window keeps both drops free', (
    tester,
  ) async {
    final rows = [for (var row = 0; row < 9; row++) 'one two'].join('\n');
    await show(
      tester,
      rows,
      window: const Size(360, 250),
      around: const EdgeInsets.only(left: 32),
    );
    await tester.selectWordAt(1.5);
    await tester.choose('Select all');
    tester.editable.renderEditable.offset.jumpTo(0);
    await tester.settleAll();
    expect(tester.selected, rows);
    final [start] = tester.handles;
    final toolbar = tester.toolbar!;
    expect(toolbar.overlaps(start), isFalse);
    expect(
      const Rect.fromLTWH(8, 8, 344, 234).expandToInclude(toolbar).size,
      const Size(344, 234),
      reason: 'in the window',
    );
    expect(tester.reachOf(isStart: true).size, _area);
    final finger = await tester.grab(0);
    await finger.moveBy(const Offset(2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, rows.substring(2));
  });

  testWidgets('without any such place the toolbar covers one drop, which is '
      'away until it is free', (tester) async {
    // The toolbar has no other place than the one from edge to edge.
    await show(tester, 'one two\nthree', window: const Size(336, 92));
    await tester.selectWordAt(1.5);
    await tester.choose('Select all');
    expect(tester.selected, 'one two\nthree');
    final toolbar = tester.toolbar!;
    expect(tester.words, ['Cut', 'Copy', 'Paste']);
    final [free] = tester.handles;
    expect(toolbar.overlaps(free), isFalse);
    expect(free.top, tester.letters(0, 7).bottom, reason: 'at the start');
    expect(tester.reachOf(isStart: false), Rect.zero);
    // Without the toolbar both are there.
    final finger = await tester.grab(0);
    await finger.moveBy(const Offset(letter, 0));
    await tester.pump();
    await tester.pump();
    expect(tester.toolbar, isNull);
    expect(tester.handles, hasLength(2));
    await finger.moveBy(const Offset(-letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'one two\nthree');
    expect(tester.handles, hasLength(1));
  });

  testWidgets('the end of a line alone can be cut', (tester) async {
    await show(tester, 'one\ntwo', around: const EdgeInsets.only(top: 200));
    await tester.selectWordAt(1.5);
    final finger = await tester.grab(0);
    await finger.moveBy(const Offset(0, line));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, '\n');
    expect(tester.handles, hasLength(2));
    final end = tester.letters(3, 3);
    expect(tester.toolbar!.bottom, end.top - gap);
    expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    await tester.choose('Cut');
    expect(tester.writing.told, ['onetwo']);
  });

  testWidgets('the end of a line that is scrolled out of view has no toolbar', (
    tester,
  ) async {
    final rows = [for (var row = 0; row < 12; row++) 'row $row'].join('\n');
    await show(
      tester,
      rows,
      around: const EdgeInsets.only(top: 200),
      maxRows: 4,
    );
    await tester.selectWordAt(1.5);
    // From the end of "row" over " 0" to the end of the line, and back past it.
    final finger = await tester.grab(0);
    await finger.moveBy(const Offset(5 * letter, 0));
    await finger.up();
    await tester.settleAll();
    final back = await tester.grab(0);
    await back.moveBy(const Offset(2 * letter, 0));
    await back.up();
    await tester.settleAll();
    await tester.pump();
    expect(tester.toolbar, isNotNull);
    tester.editable.renderEditable.offset.jumpTo(3 * line);
    await tester.settleAll();
    expect(tester.toolbar, isNull);
    expect(tester.handles, isEmpty);
  });
}
