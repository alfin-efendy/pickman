// Back on Android does what it does without the handles and the toolbar, and they go with what it leaves.

import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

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

  PageRoute<void> pageOf(Widget child) => PageRouteBuilder<void>(
    transitionDuration: Duration.zero,
    reverseTransitionDuration: Duration.zero,
    pageBuilder: (_, _, _) => Center(child: child),
  );

  /// Selects a word of the field in [child], which is the second page of [navigator].
  Future<void> select(
    WidgetTester tester,
    GlobalKey<NavigatorState> navigator,
    Widget child,
  ) async {
    unawaited(navigator.currentState!.push(pageOf(child)));
    await tester.pumpAndSettle();
    await tester.selectWordAt(1.5);
    expect(tester.handles, hasLength(2));
    expect(tester.toolbar, isNotNull);
  }

  Future<void> goBack(WidgetTester tester) async {
    await tester.binding.handlePopRoute();
    await tester.settleAll();
    expect(tester.takeException(), isNull);
  }

  void expectNothingLeft(WidgetTester tester) {
    expect(find.byType(EditableText), findsNothing);
    expect(tester.handles, isEmpty);
    expect(tester.toolbar, isNull);
  }

  testWidgets('leaves the page', (tester) async {
    tester.clipboard('copied');
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const Text('home'), navigator: navigator),
    );
    await select(tester, navigator, field());
    await goBack(tester);
    expectNothingLeft(tester);
    expect(find.text('home'), findsOneWidget);
  }, variant: _android);

  testWidgets('leaves one page of a Navigator in a page', (tester) async {
    tester.clipboard('copied');
    final inner = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(
        NavigatorPopHandler<Object?>(
          onPopWithResult: (_) => inner.currentState!.pop(),
          child: Navigator(
            key: inner,
            onGenerateRoute: (_) => pageOf(const Text('home')),
          ),
        ),
      ),
    );
    unawaited(inner.currentState!.push(pageOf(const Text('between'))));
    await select(tester, inner, field());
    await goBack(tester);
    expectNothingLeft(tester);
    expect(find.text('between'), findsOneWidget);
  }, variant: _android);

  testWidgets('closes the panel around the field and stays on the page', (
    tester,
  ) async {
    tester.clipboard('copied');
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const Text('home'), navigator: navigator),
    );
    await select(
      tester,
      navigator,
      popover.Setting(open: true, content: field()),
    );
    await goBack(tester);
    expectNothingLeft(tester);
    expect(find.text('home'), findsNothing);
    expect(
      tester.state<popover.SettingState>(find.byType(popover.Setting)).told,
      [false],
    );
  }, variant: _android);

  testWidgets('asks the application once, which keeps its page', (
    tester,
  ) async {
    tester.clipboard('copied');
    final asked = <bool>[];
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      popover.page(const Text('home'), navigator: navigator),
    );
    await select(
      tester,
      navigator,
      PopScope<void>(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) => asked.add(didPop),
        child: field(),
      ),
    );
    await goBack(tester);
    expect(asked, [false]);
    expect(tester.selected, 'one');
    expect(tester.handles, hasLength(2));
  }, variant: _android);

  testWidgets('Android hears nothing of them', (tester) async {
    tester.clipboard('copied');
    final told = <Object?>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        switch (call.method) {
          case 'SystemNavigator.setFrameworkHandlesBack':
            told.add(call.arguments);
          case 'Clipboard.hasStrings':
            return {'value': true};
        }
        return null;
      },
    );
    // Without this Flutter tells nobody.
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpWidget(popover.page(Center(child: field())));
    await tester.pumpAndSettle();
    told.clear();
    await tester.selectWordAt(1.5);
    expect(tester.handles, hasLength(2));
    expect(told, isEmpty);
  }, variant: _android);
}
