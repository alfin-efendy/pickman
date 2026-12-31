// A text field without an Overlay above it, which the handles and the toolbar need: it says so once in development
// builds, and does without them.

import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'selection_stage.dart';
import 'stage.dart';
import 'text_stage.dart';

void main() {
  for (final MapEntry(key: component, value: make) in fields.entries) {
    group(component, () {
      Widget field({bool readOnly = false}) => Center(
        child: SizedBox(
          width: 500,
          child: Writing(
            (value, onValueChange) => make(
              label: 'Name',
              value: value,
              onValueChange: onValueChange,
              readOnly: readOnly,
            ),
            start: name,
          ),
        ),
      );

      testWidgets('selects a word by each gesture, without the tools', (
        tester,
      ) async {
        tester.clipboard('copied');
        final reports = await reportsOf(() async {
          for (final readOnly in [false, true]) {
            await tester.pumpWidget(app(field(readOnly: readOnly)));
            await tester.selectWordAt(2.5);
            expect(tester.selected, 'Alfina');
            await tester.twiceAt(tester.letterAt(9.5));
            expect(tester.selected, 'Kusumawardhani');
            // On the caret that is there, and beside the text.
            await tester.tapAt(tester.letterAt(3.1));
            await tester.settleAll();
            await tester.tapAt(tester.letterAt(3.1));
            await tester.settleAll();
            await tester.tapAt(const Offset(4, 4));
            await tester.settleAll();
            expect(tester.takeException(), isNull);
            expect(find.byType(EditableText), findsOneWidget);
            expect([...tester.handles, ?tester.toolbar], isEmpty);
          }
        });
        expect(reports, [
          allOf(
            startsWith('pickman: $component "Name": there is no Overlay'),
            contains('Overlay.wrap'),
          ),
        ]);
      }, variant: TargetPlatformVariant.all());

      testWidgets('takes the keys and the actions of a screen reader', (
        tester,
      ) async {
        final clip = tester.clipboard('copied');
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(app(field()));
        await tester.selectWordAt(2.5);
        await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
        await tester.sendKeyEvent(LogicalKeyboardKey.keyC);
        await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
        await tester.settleAll();
        expect(clip.text, 'Alfina');
        SemanticsNode node() => allAnnounced(tester).firstWhere(
          (node) => node.getSemanticsData().flagsCollection.isTextField,
        );
        Set<SemanticsAction> actions() => {
          for (final action in [
            SemanticsAction.cut,
            SemanticsAction.copy,
            SemanticsAction.paste,
          ])
            if (node().getSemanticsData().hasAction(action)) action,
        };
        expect(actions(), hasLength(3));
        tester.binding.renderViews.single.owner!.semanticsOwner!.performAction(
          node().id,
          SemanticsAction.cut,
        );
        await tester.settleAll();
        expect(tester.writing.value, ' Kusumawardhani');
        await tester.write('Alf');
        expect(tester.writing.value, 'Alf');
        expect(tester.takeException(), isNull);
        semantics.dispose();
      });

      testWidgets('says nothing with an Overlay, and has them', (tester) async {
        tester.clipboard('copied');
        final reports = await reportsOf(() async {
          await tester.pumpWidget(page(field()));
          await tester.selectWordAt(2.5);
        });
        expect(reports, isEmpty);
        expect(tester.handles, hasLength(2));
        expect(tester.toolbar, isNotNull);
      });
    });
  }
}
