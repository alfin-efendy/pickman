// An iPhone from the version that has a menu of its own for a text: that stands in for the toolbar. And a
// password, which gives nothing out.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'selection_stage.dart';
import 'text_stage.dart';

const _iPhone = TargetPlatformVariant({TargetPlatform.iOS});

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
  group('PmInput, a password', _password);
}

/// The menu of the system hides because the user has pressed it or something else.
Future<void> _systemHides(WidgetTester tester, Clip clip) async {
  clip.menu = null;
  await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
    SystemChannels.platform.name,
    SystemChannels.platform.codec.encodeMethodCall(
      const MethodCall('ContextMenu.onDismissSystemContextMenu', <Object?>[]),
    ),
    null,
  );
  await tester.settleAll();
}

void _both(Make make) {
  Widget field({
    bool hasMenu = true,
    bool readOnly = false,
    bool disabled = false,
    String label = 'Name',
    FocusNode? focusNode,
    Key? key,
  }) => Builder(
    key: key,
    builder: (context) => MediaQuery(
      data: MediaQuery.of(context)
          .copyWith(supportsShowingSystemContextMenu: hasMenu),
      child: SizedBox(
        width: 500,
        child: Writing(
          (value, onValueChange) => make(
            label: label,
            value: value,
            onValueChange: onValueChange,
            readOnly: readOnly,
            disabled: disabled,
            focusNode: focusNode,
          ),
          start: name,
        ),
      ),
    ),
  );

  testWidgets('has the menu of the system at the selection, and no toolbar', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expect(tester.handles, hasLength(2));
    expect(tester.toolbar, isNull);
    final letters = tester.letters(0, 6);
    // With the drops below it, which it does not cover.
    expect(
      clip.menu!.place,
      Rect.fromLTRB(
        letters.left,
        letters.top,
        letters.right,
        letters.bottom + drop,
      ),
    );
    expect(clip.menu!.items, [
      'cut',
      'copy',
      'paste',
      'selectAll',
      'lookUp',
      'searchWeb',
      'share',
    ]);

    final asked = clip.menus;
    await _systemHides(tester, clip);
    expect(tester.handles, hasLength(2), reason: 'the selection stays');
    expect(tester.toolbar, isNull);
    // It does not come back by itself, whatever is drawn anew.
    await tester.pumpWidget(page(field()));
    await tester.settleAll();
    expect(clip.menu, isNull);
    expect(clip.menus, asked);
  }, variant: _iPhone);

  testWidgets('has the toolbar of the kit where there is no such menu', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field(hasMenu: false)));
    await tester.selectWordAt(2.5);
    expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    expect(clip.menu, isNull);
  }, variant: _iPhone);

  testWidgets('has the toolbar of the kit while it is read only', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field(readOnly: true)));
    await tester.selectWordAt(2.5);
    expect(tester.words, ['Copy', 'Select all']);
    expect(clip.menu, isNull);
  }, variant: _iPhone);

  testWidgets('changes from one to the other when it becomes read only', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expect(clip.menu, isNotNull);
    await tester.pumpWidget(page(field(readOnly: true)));
    await tester.settleAll();
    expect(clip.menu, isNull);
    expect(tester.words, ['Copy', 'Select all']);
    await tester.pumpWidget(page(field()));
    await tester.settleAll();
    expect(tester.toolbar, isNull);
    expect(clip.menu, isNotNull);
  }, variant: _iPhone);

  testWidgets('takes the menu away under a finger, and shows it again', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(letter, 0));
    await tester.pump();
    expect(clip.menu, isNull);
    await finger.up();
    await tester.settleAll();
    expect(clip.menu!.place.right, tester.letters(0, 7).right);
  }, variant: _iPhone);

  for (final (how, end) in <(String, Widget? Function(Widget))>[
    ('leaves the page', (_) => const SizedBox()),
    ('is disabled', (_) => field(disabled: true)),
    ('loses the focus', (_) => null),
  ]) {
    testWidgets('takes the menu away when it $how', (tester) async {
      final clip = tester.clipboard('copied');
      await tester.pumpWidget(page(field()));
      await tester.selectWordAt(2.5);
      expect(clip.menu, isNotNull);
      if (end(const SizedBox()) case final after?) {
        await tester.pumpWidget(page(after));
      } else {
        FocusManager.instance.primaryFocus!.unfocus();
      }
      await tester.settleAll();
      expect(clip.menu, isNull);
      expect(tester.handles, isEmpty);
      expect(tester.takeException(), isNull);
    }, variant: _iPhone);
  }

  testWidgets('hands the menu over to another field', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(
      page(
        Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            field(key: const ValueKey(1)),
            const SizedBox(height: 100),
            field(key: const ValueKey(2), label: 'Other'),
          ],
        ),
      ),
    );
    for (final index in [0, 1, 0]) {
      final text = tester.getTopLeft(find.byType(EditableText).at(index));
      await tester.longPressAt(text + const Offset(2.5 * letter, line / 2));
      await tester.settleAll();
      expect(clip.menu!.place.top, text.dy);
      expect(tester.handles, hasLength(2));
    }
    expect(tester.takeException(), isNull);
  }, variant: _iPhone);

  testWidgets('has it at the caret, with what can act there', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.tapAt(tester.letterAt(3.1));
    await tester.settleAll();
    expect(clip.menu, isNull);
    await tester.tapAt(tester.letterAt(3.1));
    await tester.settleAll();
    expect(clip.menu!.items, ['paste', 'selectAll']);
    expect(tester.handles, isEmpty);
  }, variant: _iPhone);

  testWidgets('brings the menu back for a handle that is dragged after the '
      'system has hidden it', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    await _systemHides(tester, clip);
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(2 * letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'Alfina K');
    expect(clip.menu!.place.right, tester.letters(0, 8).right);
  }, variant: _iPhone);

  testWidgets('takes the menu away when the system has none any more', (
    tester,
  ) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    expect(clip.menu, isNotNull);
    await tester.pumpWidget(page(field(hasMenu: false)));
    await tester.settleAll();
    expect(clip.menu, isNull);
    expect(tester.words, ['Cut', 'Copy', 'Paste', 'Select all']);
    await tester.pumpWidget(page(field()));
    await tester.settleAll();
    expect(clip.menu, isNotNull);
    expect(tester.toolbar, isNull);
  }, variant: _iPhone);

  testWidgets(
    'takes the menu away when it gets another focus node that takes no '
    'focus',
    (tester) async {
      final clip = tester.clipboard('copied');
      final nodes = [FocusNode(), FocusNode()];
      addTearDown(() {
        for (final node in nodes) {
          node.dispose();
        }
      });
      Widget show(int node, {required bool isExcluded}) => page(
        ExcludeFocus(
          excluding: isExcluded,
          child: field(focusNode: nodes[node]),
        ),
      );
      await tester.pumpWidget(show(0, isExcluded: false));
      await tester.selectWordAt(2.5);
      expect(clip.menu, isNotNull);
      // Another node alone keeps it.
      await tester.pumpWidget(show(1, isExcluded: false));
      await tester.settleAll();
      expect(clip.menu, isNotNull);
      await tester.pumpWidget(show(0, isExcluded: true));
      await tester.settleAll();
      expect(tester.takeException(), isNull);
      expect(clip.menu, isNull);
      expect(tester.handles, isEmpty);
    },
    variant: _iPhone,
  );

  testWidgets('keeps its handles when the menu selects all', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(2.5);
    // The system changes the selection itself, and its menu goes.
    tester.testTextInput.updateEditingValue(
      const TextEditingValue(
        text: name,
        selection: TextSelection(baseOffset: 0, extentOffset: name.length),
      ),
    );
    await tester.pump();
    final asked = clip.menus;
    await _systemHides(tester, clip);
    expect(tester.selected, name);
    expect(tester.handles, hasLength(2));
    expect(clip.menu, isNull);
    expect(clip.menus, asked);
  }, variant: _iPhone);
}

void _password() {
  Widget field({
    PmInputKind kind = PmInputKind.password,
    bool readOnly = false,
  }) => SizedBox(
    width: 500,
    child: Writing(
      (value, onValueChange) => PmInput(
        label: 'Password',
        kind: kind,
        value: value,
        onValueChange: onValueChange,
        readOnly: readOnly,
      ),
      start: 'secret',
    ),
  );

  testWidgets('has neither "Cut" nor "Copy"', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field()));
    await tester.tapAt(tester.letterAt(3.1));
    await tester.settleAll();
    await tester.tapAt(tester.letterAt(3.1));
    await tester.settleAll();
    expect(tester.words, ['Paste', 'Select all']);
    await tester.choose('Select all');
    expect(tester.words, ['Paste']);
    expect(tester.handles, hasLength(2));
    await tester.choose('Paste');
    expect(tester.writing.told, ['copied']);
    expect(clip.text, 'copied');
  }, variant: TargetPlatformVariant.all());

  testWidgets('that is read only has no toolbar at all', (tester) async {
    tester.clipboard('copied');
    await tester.pumpWidget(page(field(readOnly: true)));
    await tester.selectWordAt(2.5);
    expect(tester.toolbar, isNull);
  });

  testWidgets('that was a text gives nothing out any more', (tester) async {
    final clip = tester.clipboard('copied');
    await tester.pumpWidget(page(field(kind: PmInputKind.text)));
    await tester.selectWordAt(2.5);
    expect(tester.words, ['Cut', 'Copy', 'Paste']);
    final finger = await tester.startGesture(tester.getCenter(word('Copy')));
    await tester.pumpWidget(page(field()));
    await finger.up();
    await tester.settleAll();
    expect(tester.words, isNot(contains('Copy')));
    expect(clip.text, 'copied');
    expect(tester.takeException(), isNull);
  }, variant: TargetPlatformVariant.all());
}
