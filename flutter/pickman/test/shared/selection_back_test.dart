// Back on Android: it takes the handles and the toolbar away first, and then does what it did.

import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../popover/application.dart' as popover;
import 'selection_stage.dart';
import 'text_stage.dart';

const _android = TargetPlatformVariant({TargetPlatform.android});

void main() {
  setUp(() => WidgetController.hitTestWarningShouldBeFatal = true);
  tearDown(() => WidgetController.hitTestWarningShouldBeFatal = false);

  for (final MapEntry(:key, value: make) in fields.entries) {
    group(key, () => _both(make));
  }
}

void _both(Make make) {
  Widget field() => SizedBox(
    width: 300,
    child: Writing(
      (value, onValueChange) =>
          make(label: 'Name', value: value, onValueChange: onValueChange),
      start: 'one two',
    ),
  );

  Future<bool> goBack(WidgetTester tester) async {
    final isTaken = await tester.binding.handlePopRoute();
    await tester.settleAll();
    return isTaken;
  }

  void expectOnlySelection(WidgetTester tester, {required bool hasFocus}) {
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
    expect(tester.selected, 'one');
    expect(tester.editable.widget.focusNode.hasFocus, hasFocus);
  }

  /// An application whose second page has [child], and what it has told Android of Back.
  Future<List<Object?>> showPage(WidgetTester tester, Widget child) async {
    tester.clipboard('copied');
    final told = tester.toldOfBack();
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const Text('home'), navigator: navigator),
    );
    unawaited(
      navigator.currentState!.push(
        PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          reverseTransitionDuration: Duration.zero,
          pageBuilder: (_, _, _) => Center(child: child),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return told;
  }

  testWidgets('on a page, which it leaves the next time', (tester) async {
    await showPage(tester, field());
    await tester.selectWordAt(1.5);
    expect(tester.handles, hasLength(2));
    expect(tester.toolbar, isNotNull);
    expect(await goBack(tester), isTrue);
    expectOnlySelection(tester, hasFocus: true);
    await goBack(tester);
    expect(find.byType(EditableText), findsNothing);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('on a page of a Navigator in a page', (tester) async {
    await showPage(
      tester,
      Navigator(
        onGenerateRoute: (_) => PageRouteBuilder<void>(
          pageBuilder: (_, _, _) => Center(child: field()),
        ),
      ),
    );
    await tester.selectWordAt(1.5);
    await goBack(tester);
    expectOnlySelection(tester, hasFocus: true);
    await goBack(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('with handles alone', (tester) async {
    await showPage(tester, field());
    await tester.selectWordAt(1.5);
    // While a finger drags one there is no toolbar.
    final finger = await tester.grab(1);
    await finger.moveBy(const Offset(letter, 0));
    await tester.pump();
    expect(tester.toolbar, isNull);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(tester.handles, isEmpty);
    await finger.moveBy(const Offset(letter, 0));
    await finger.up();
    await tester.settleAll();
    expect(tester.selected, 'one ');
    expect(tester.handles, isEmpty);
    expect(find.text('home'), findsNothing);
  }, variant: _android);

  testWidgets('with the toolbar at a caret', (tester) async {
    await showPage(tester, field());
    for (var tap = 0; tap < 2; tap++) {
      await tester.tapAt(tester.letterAt(2.1));
      await tester.settleAll();
    }
    expect(tester.toolbar, isNotNull);
    await goBack(tester);
    expect(tester.toolbar, isNull);
    expect(tester.shown.selection.extentOffset, 2);
    await goBack(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('in a panel, which it closes the next time', (tester) async {
    await showPage(tester, popover.Setting(open: true, content: field()));
    final setting = tester.state<popover.SettingState>(
      find.byType(popover.Setting),
    );
    await tester.selectWordAt(1.5);
    expect(tester.handles, hasLength(2));
    await goBack(tester);
    expectOnlySelection(tester, hasFocus: true);
    expect(setting.told, isEmpty);
    await goBack(tester);
    expect(setting.told, [false]);
    expect(find.text('home'), findsNothing);
    await goBack(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('in a dialog of the application', (tester) async {
    tester.clipboard('copied');
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const Text('home'), navigator: navigator),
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
    await tester.selectWordAt(1.5);
    await goBack(tester);
    expectOnlySelection(tester, hasFocus: true);
    await goBack(tester);
    expect(find.byType(EditableText), findsNothing);
  }, variant: _android);

  testWidgets('does what it did while nothing is there', (tester) async {
    await showPage(tester, field());
    await tester.selectWordAt(1.5);
    // A key takes them away.
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.settleAll();
    expectOnlySelection(tester, hasFocus: true);
    await goBack(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('leaves the page when the selection is scrolled out of view', (
    tester,
  ) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await showPage(
      tester,
      ListView(
        controller: scroll,
        children: [
          const SizedBox(height: 200),
          Center(child: field()),
          const SizedBox(height: 2000),
        ],
      ),
    );
    await tester.selectWordAt(1.5);
    scroll.jumpTo(400);
    await tester.settleAll();
    expect(tester.handles, isEmpty);
    await goBack(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('a button of the application that goes back needs one press', (
    tester,
  ) async {
    await showPage(
      tester,
      Column(
        children: [
          const SizedBox(height: 200),
          field(),
          Builder(
            builder: (context) => PmButton(
              label: 'Leave',
              onPress: () => Navigator.of(context).maybePop(),
            ),
          ),
        ],
      ),
    );
    await tester.selectWordAt(1.5);
    expect(tester.handles, hasLength(2));
    await tester.tap(find.text('Leave'));
    await tester.settleAll();
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('Android is told that the application wants Back, on the first '
      'page too', (tester) async {
    tester.clipboard('copied');
    final told = tester.toldOfBack();
    await tester.pumpWidget(popover.page(Center(child: field())));
    await tester.pumpAndSettle();
    told.clear();
    await tester.selectWordAt(1.5);
    expect(told, [true]);
    expect(await goBack(tester), isTrue);
    expectOnlySelection(tester, hasFocus: true);
    expect(told, [true, false]);
  }, variant: _android);

  testWidgets('works without a Navigator', (tester) async {
    tester.clipboard('copied');
    final told = tester.toldOfBack();
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(1.5);
    expect(told, [true]);
    expect(await goBack(tester), isTrue);
    expectOnlySelection(tester, hasFocus: true);
    expect(told, [true, false]);
    expect(await goBack(tester), isFalse);
  }, variant: _android);

  testWidgets('leaves nothing behind when the field goes meanwhile', (
    tester,
  ) async {
    tester.clipboard('copied');
    final told = tester.toldOfBack();
    await tester.pumpWidget(page(field()));
    await tester.selectWordAt(1.5);
    await tester.pumpWidget(page(const SizedBox()));
    await tester.settleAll();
    expect(told, [true, false]);
    expect(await goBack(tester), isFalse);
    expect(tester.takeException(), isNull);
  }, variant: _android);

  testWidgets(
    'keeps no page of an iPhone or of a computer',
    (tester) async {
      await showPage(tester, field());
      await tester.selectWordAt(1.5);
      expect(tester.handles, hasLength(2));
      await goBack(tester);
      expect(find.text('home'), findsOneWidget);
    },
    variant: const TargetPlatformVariant({
      TargetPlatform.iOS,
      TargetPlatform.windows,
    }),
  );
}

extension on WidgetTester {
  /// What the application tells Android of whether it wants to hear of Back. Comes after `clipboard()`.
  List<Object?> toldOfBack() {
    final told = <Object?>[];
    final messenger = binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      switch (call.method) {
        case 'SystemNavigator.setFrameworkHandlesBack':
          told.add(call.arguments);
        case 'Clipboard.hasStrings':
          return {'value': true};
      }
      return null;
    });
    // Without this it tells nobody.
    binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    return told;
  }
}
