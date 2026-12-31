// What stands on the screen and is said by itself: once, also when its page goes and comes back after the live second.

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/announce.dart';

import '../popover/application.dart' show page;
import 'stage.dart';

void main() {
  /// A Field and a Badge that both have something to say, in a page that may be hidden.
  Widget at(
    String? error,
    String label, {
    GlobalKey<NavigatorState>? navigator,
    bool visible = true,
    ScrollController? scroll,
  }) => page(
    navigator: navigator,
    Visibility(
      visible: visible,
      maintainState: true,
      child: SingleChildScrollView(
        controller: scroll,
        child: Column(
          children: [
            PmField(label: 'Name', error: error, control: const PmInput()),
            PmBadge(label: label, live: true),
            const SizedBox(height: 4000),
          ],
        ),
      ),
    ),
  );

  testWidgets('it is one node for a phone, with its role, and a text without '
      'either when it says nothing', (tester) async {
    final semantics = tester.ensureSemantics();
    for (final (label, role, speaks) in [
      ('Saved', SemanticsRole.status, true),
      ('Lost', SemanticsRole.alert, true),
      ('Saved', SemanticsRole.status, false),
      ('Lost', null, false),
    ]) {
      await tester.pumpWidget(
        app(
          Announced(
            role: role,
            speaks: speaks,
            label: label,
            value: 'Loading',
            child: const Text('Seen only'),
          ),
        ),
      );
      final data = allAnnounced(tester)
          .map((node) => node.getSemanticsData())
          .singleWhere((data) => data.label != '');
      expect(data.label, label);
      expect(data.value, 'Loading');
      expect(data.role, role ?? SemanticsRole.none);
      expect(data.flagsCollection.isLiveRegion, speaks);
    }
    semantics.dispose();
  });

  testWidgets('it is not said again when the page scrolls it out and back', (
    tester,
  ) async {
    final ear = PhoneEar(tester);
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await ear.show(at(null, 'Off', scroll: scroll));
    await ear.show(at('Too long.', 'On', scroll: scroll));
    await ear.pass();
    for (final to in [2500.0, 0.0]) {
      scroll.jumpTo(to);
      await ear.pass(frames: 3);
    }
    expect(ear.android, unorderedEquals(['On', 'Too long.']));
    expect(ear.ios, unorderedEquals(['On', 'Too long.']));
    ear.dispose();
  });

  for (final (name, opaque) in [('another page', true), ('a dialog', false)]) {
    testWidgets('it is not said again when $name goes that lay over it, and '
        'neither is what came meanwhile', (tester) async {
      final ear = PhoneEar(tester);
      final navigator = GlobalKey<NavigatorState>();
      Future<void> cover() async {
        navigator.currentState!.push(
          PageRouteBuilder<void>(
            opaque: opaque,
            pageBuilder: (_, _, _) =>
                const BlockSemantics(child: Text('Above')),
          ),
        );
        await ear.pass();
        expect(allAnnouncedAs(tester, 'Name'), isEmpty);
      }

      Future<void> uncover() async {
        navigator.currentState!.pop();
        await ear.pass();
        expect(allAnnouncedAs(tester, 'Name'), hasLength(1));
      }

      await ear.show(at(null, 'Off', navigator: navigator));
      await ear.show(at('Too long.', 'On', navigator: navigator));
      await ear.pass(frames: 1);
      await ear.elapse(1000);
      ear.android.clear();
      ear.ios.clear();
      for (var time = 0; time < 2; time++) {
        await cover();
        await uncover();
      }
      expect([ear.android, ear.ios], [isEmpty, isEmpty]);

      await cover();
      await ear.show(at('Too short.', 'Off', navigator: navigator));
      await ear.pass(frames: 1);
      await ear.elapse(1000);
      await uncover();
      expect(allAnnouncedAs(tester, 'Too short.'), hasLength(1));
      expect([ear.android, ear.ios], [isEmpty, isEmpty]);
      // The same text as before, which is news now.
      await ear.show(at('Too long.', 'On', navigator: navigator));
      await ear.pass();
      expect(ear.android, unorderedEquals(['On', 'Too long.']));
      expect(ear.ios, unorderedEquals(['On', 'Too long.']));
      ear.dispose();
    });
  }

  testWidgets('it is not said again when it is hidden and shown', (
    tester,
  ) async {
    final ear = PhoneEar(tester);
    await ear.show(at(null, 'Off'));
    await ear.show(at('Too long.', 'On'));
    await ear.pass(frames: 1);
    await ear.elapse(1000);
    await ear.show(at('Too long.', 'On', visible: false));
    await ear.pass(frames: 3);
    expect(allAnnouncedAs(tester, 'On'), isEmpty);
    await ear.show(at('Too long.', 'On'));
    await ear.pass();
    expect(allAnnouncedAs(tester, 'On'), hasLength(1));
    expect(ear.android, unorderedEquals(['On', 'Too long.']));
    expect(ear.ios, unorderedEquals(['On', 'Too long.']));
    ear.dispose();
  });
}
