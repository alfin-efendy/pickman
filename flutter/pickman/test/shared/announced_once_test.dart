// A phone gets one second to read a new text. Whatever happens to it later, it hears it no second time.
// `announced_test.dart` has what is said at all.

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart' show PhoneEar, allAnnounced, allAnnouncedAs, ms16;
import 'text_stage.dart';

/// The labels that are a live region in the frame that was drawn last.
List<String> liveIn(WidgetTester tester) => [
  for (final node in allAnnounced(tester))
    if (node.getSemanticsData() case final data
        when data.flagsCollection.isLiveRegion)
      data.label,
];

/// Every node with a label, by its id.
Map<int, String> labelsIn(WidgetTester tester) => {
  for (final node in allAnnounced(tester))
    if (node.getSemanticsData().label case final label when label != '')
      node.id: label,
};

void main() {
  // A Field with an error, a Badge that is live, and a text beside them.
  Widget both(String? error, String label, {String extra = 'Extra'}) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(extra),
      PmField(label: 'Name', error: error, control: const PmInput()),
      PmBadge(label: label, live: true),
    ],
  );

  group('a text stays live for one second from the update that brings it:', () {
    for (final (name, make) in <(String, Widget Function(String))>[
      (
        'an error that appears',
        (text) => PmField(
          label: 'Name',
          error: text == 'Before' ? null : text,
          control: const PmInput(),
        ),
      ),
      (
        'another text of an error',
        (text) => PmField(label: 'Name', error: text, control: const PmInput()),
      ),
      ('a live Badge', (text) => PmBadge(label: text, live: true)),
    ]) {
      testWidgets(name, (tester) async {
        final ear = PhoneEar(tester);
        await ear.show(page(make('Before')));
        await ear.pass();
        await ear.show(page(make('Now')));
        // An error waits a frame for the focus.
        if (ear.android.isEmpty) await ear.pass(frames: 1);
        expect(liveIn(tester), ['Now']);
        expect(
          [ear.android, ear.ios],
          [
            ['Now'],
            ['Now'],
          ],
        );
        final node = labelsIn(tester);
        // TalkBack asks for the node from another process. An intervening frame must not silence it.
        var elapsed = 0;
        for (final at in [16, 25, 55, 250, 999]) {
          await ear.elapse(at - elapsed);
          expect(ear.liveOnRequest, 'Now', reason: 'at $at ms');
          elapsed = at;
        }
        // The same node stays, no longer live.
        await ear.elapse(1);
        expect(ear.liveOnRequest, isNull);
        expect(liveIn(tester), isEmpty);
        expect(labelsIn(tester), node);
        final data = allAnnouncedAs(tester, 'Now').single;
        expect(data.role, SemanticsRole.status);
        await ear.pass();
        expect(
          [ear.android, ear.ios],
          [
            ['Now'],
            ['Now'],
          ],
        );
        ear.dispose();
      });
    }

    testWidgets('only a new label starts the second again', (tester) async {
      final ear = PhoneEar(tester);
      Widget at(String text, {bool live = true}) =>
          page(PmBadge(label: text, live: live), reduced: true);
      await ear.show(at('Off'));
      await ear.show(at('One'));
      await ear.elapse(700);
      expect(ear.liveOnRequest, 'One');
      await ear.show(at('Two'));
      await ear.elapse(300);
      expect(ear.liveOnRequest, 'Two');
      await ear.show(at('Two'));
      await ear.elapse(699);
      expect(ear.liveOnRequest, 'Two');
      await ear.elapse(1);
      expect(liveIn(tester), isEmpty);
      await ear.show(at('Three'));
      expect(ear.liveOnRequest, 'Three');
      await ear.show(at('Three', live: false));
      expect(liveIn(tester), isEmpty);
      await ear.show(at('Three'));
      expect(liveIn(tester), isEmpty);
      expect(ear.android, ['One', 'Two', 'Three']);
      expect(ear.ios, ear.android);
      ear.dispose();
    });

    testWidgets(
      'it asks for no frame until the end and leaves no timer behind',
      (tester) async {
        final ear = PhoneEar(tester);
        Widget at(String error) => page(
          PmField(label: 'Name', error: error, control: const PmInput()),
        );
        await ear.show(at('Bad.'));
        await ear.show(at('Worse.'));
        await ear.pass(frames: 1);
        expect(liveIn(tester), ['Worse.']);
        expect(tester.binding.hasScheduledFrame, isFalse);
        await ear.elapse(999);
        expect(tester.binding.hasScheduledFrame, isFalse);
        expect(ear.liveOnRequest, 'Worse.');
        await ear.elapse(1);
        expect(liveIn(tester), isEmpty);
        expect(tester.binding.hasScheduledFrame, isFalse);
        await ear.show(at('Bad.'));
        await ear.pass(frames: 1);
        expect(liveIn(tester), ['Bad.']);
        await ear.show(const SizedBox());
        await ear.pass(frames: 1);
        expect(tester.takeException(), isNull);
        expect(tester.binding.hasScheduledFrame, isFalse);
        ear.dispose();
      },
    );
  });

  // Each hides it all, and shows it again.
  final ways = <String, Widget Function(Widget child, {required bool hidden})>{
    'an IndexedStack': (child, {required hidden}) =>
        IndexedStack(index: hidden ? 1 : 0, children: [child, const Text('B')]),
    'an Offstage': (child, {required hidden}) =>
        Offstage(offstage: hidden, child: child),
    'an ExcludeSemantics': (child, {required hidden}) =>
        ExcludeSemantics(excluding: hidden, child: child),
    'a Visibility': (child, {required hidden}) =>
        Visibility(visible: !hidden, maintainState: true, child: child),
    'a BlockSemantics above it': (child, {required hidden}) => Stack(
      children: [
        child,
        if (hidden) const BlockSemantics(child: Text('Above')),
      ],
    ),
    'an Opacity of 0': (child, {required hidden}) =>
        Opacity(opacity: hidden ? 0 : 1, child: child),
    'a TickerMode': (child, {required hidden}) =>
        TickerMode(enabled: !hidden, child: child),
  };
  for (final MapEntry(key: name, value: wrap) in ways.entries) {
    for (final isMerged in [false, true]) {
      testWidgets('it is not said again when $name hides it and shows it'
          '${isMerged ? ', merged with its neighbours' : ''}', (tester) async {
        final ear = PhoneEar(tester);
        Widget at(String? error, String label, {bool hidden = false}) {
          final child = both(error, label);
          return page(
            wrap(
              isMerged ? MergeSemantics(child: child) : child,
              hidden: hidden,
            ),
          );
        }

        for (final frames in [0, 1, 30]) {
          await ear.show(at(null, 'Off'));
          await ear.show(at('Bad.', 'On'));
          await ear.pass(frames: 1);
          await ear.show(at('Worse.', 'On'));
          await ear.pass(frames: 1);
          expect(ear.android.join(), contains('Worse.'));
          expect(ear.ios.join(), contains('Worse.'));
          await ear.elapse(1000);
          await ear.pass(frames: frames);
          ear.android.clear();
          ear.ios.clear();
          for (var time = 0; time < 2; time++) {
            await ear.show(at('Worse.', 'On', hidden: true));
            await ear.pass(frames: 2);
            await ear.show(at('Worse.', 'On'));
            await ear.pass(frames: 2);
          }
          expect(labelsIn(tester).values.join(), contains('Worse.'));
          expect([ear.android, ear.ios], [isEmpty, isEmpty]);
          await ear.show(const SizedBox());
        }
        ear.dispose();
      });
    }
  }

  testWidgets('it is not said when the screen reader comes on later, or goes '
      'and comes back', (tester) async {
    Widget at(String? error, String label) => page(both(error, label));
    // One of the frames that follow, or none of them.
    for (final frames in [0, 1, 30]) {
      await tester.pumpWidget(at(null, 'Off'));
      await tester.pumpWidget(at('Bad.', 'On'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      for (var frame = 0; frame < frames; frame++) {
        await tester.pump(ms16);
      }
      for (var time = 0; time < 2; time++) {
        final semantics = tester.ensureSemantics();
        await tester.pump();
        expect(labelsIn(tester).values, containsAll(['Bad.', 'On']));
        expect(liveIn(tester), isEmpty);
        semantics.dispose();
        await tester.pump();
        expect(tester.binding.semanticsEnabled, isFalse);
      }
      await tester.pumpWidget(const SizedBox());
    }
  }, semanticsEnabled: false);

  testWidgets('it is not said again when a neighbour changes that is merged '
      'with it', (tester) async {
    final ear = PhoneEar(tester);
    Widget at(String? error, String label, String extra) =>
        page(MergeSemantics(child: both(error, label, extra: extra)));
    await ear.show(at(null, 'Off', 'A'));
    await ear.show(at('Bad.', 'Off', 'A'));
    await ear.pass(frames: 1);
    expect(ear.android, ['A\nName\nBad.\nOff']);
    expect(ear.ios, ear.android);
    // In the first frame after the second is up, and later.
    await ear.elapse(1000);
    for (final extra in ['B', 'C']) {
      await ear.show(at('Bad.', 'Off', extra));
      expect(labelsIn(tester).values, ['$extra\nName\nBad.\nOff']);
      await ear.pass();
    }
    expect(ear.android, hasLength(1));
    expect(ear.ios, hasLength(1));
    await ear.show(at('Bad.', 'On', 'C'));
    await ear.pass();
    await ear.show(at('Worse.', 'On', 'C'));
    await ear.pass();
    const all = [
      'A\nName\nBad.\nOff',
      'C\nName\nBad.\nOn',
      'C\nName\nWorse.\nOn',
    ];
    expect(ear.android, all);
    expect(ear.ios, all);
    ear.dispose();
  });

  group('an error that stands there keeps its node when its text changes,', () {
    Widget at(String error, FocusNode focus) => page(
      Semantics(
        container: true,
        explicitChildNodes: true,
        child: PmField(
          label: 'Name',
          error: error,
          control: PmInput(focusNode: focus),
        ),
      ),
    );
    for (final isWithFocus in [false, true]) {
      testWidgets(isWithFocus ? 'also when the control says it' : 'by itself', (
        tester,
      ) async {
        final ear = PhoneEar(tester);
        final focus = FocusNode();
        addTearDown(focus.dispose);
        await ear.show(at('Bad.', focus));
        await ear.pass();
        final [control, error] = labelsIn(tester).keys.toList();
        expect(labelsIn(tester)[error], 'Bad.');
        for (final text in ['Worse.', 'Bad.']) {
          final before = labelsIn(tester)[error]!;
          if (isWithFocus) {
            WidgetsBinding.instance.addPostFrameCallback(
              (_) => focus.requestFocus(),
            );
          }
          await ear.show(at(text, focus));
          // Who says it is known a frame later. Until then the old text stands there, and the control has the
          // new one already.
          expect(labelsIn(tester), {control: 'Name', error: before});
          expect(
            allAnnouncedAs(tester, 'Name').single.hint,
            text,
            reason: 'the hint of the control',
          );
          expect(find.text(text), findsOneWidget);
          await ear.pass(frames: 1);
          expect(labelsIn(tester), {control: 'Name', error: text});
          for (var frame = 0; frame < 5; frame++) {
            await ear.pass(frames: 1);
            expect(labelsIn(tester), {control: 'Name', error: text});
          }
          focus.unfocus();
          await ear.pass();
        }
        expect(ear.android, isWithFocus ? isEmpty : ['Worse.', 'Bad.']);
        expect(ear.ios, ear.android);
        ear.dispose();
      });
    }

    testWidgets('and one that is itself again a frame later is no news', (
      tester,
    ) async {
      final ear = PhoneEar(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await ear.show(at('Bad.', focus));
      await ear.show(at('Worse.', focus));
      await ear.show(at('Bad.', focus));
      await ear.pass();
      expect([ear.android, ear.ios], [isEmpty, isEmpty]);
      expect(labelsIn(tester).values, ['Name', 'Bad.']);
      // The last one of several that follow each other is said.
      for (final error in ['One.', 'Two.', 'Three.']) {
        await ear.show(at(error, focus));
      }
      await ear.pass();
      expect(ear.android, ['Three.']);
      expect(ear.ios, ['Three.']);
      ear.dispose();
    });
  });

  testWidgets('what comes below the edge of a list is not said later', (
    tester,
  ) async {
    for (final isBadge in [false, true]) {
      final ear = PhoneEar(tester);
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      Widget at(String? text) => page(
        ListView(
          controller: scroll,
          children: [
            // Out of sight, and near enough to be built.
            const SizedBox(height: 625),
            isBadge
                ? PmBadge(label: text ?? 'Off', live: true)
                : PmField(label: 'Name', error: text, control: const PmInput()),
            const SizedBox(height: 900),
          ],
        ),
      );
      await ear.show(at(null));
      await ear.show(at('Now'));
      await ear.pass();
      final data = allAnnouncedAs(tester, 'Now').single;
      expect(data.flagsCollection.isHidden, isTrue);
      expect(ear.android, isEmpty);
      expect(ear.ios, ['Now'], reason: 'it does not ask whether it is seen');
      scroll.jumpTo(250);
      await ear.pass(frames: 3);
      expect(
        allAnnouncedAs(tester, 'Now').single.flagsCollection.isHidden,
        isFalse,
      );
      expect(ear.android, isEmpty);
      expect(ear.ios, ['Now']);
      // The next one is seen, and said.
      await ear.show(at('Then'));
      await ear.pass();
      expect(ear.android, ['Then']);
      expect(ear.ios, ['Now', 'Then']);
      ear.dispose();
      await tester.pumpWidget(const SizedBox());
    }
  });

  group('the ear of a phone', () {
    Widget region(String label, {bool live = true, bool? checked}) => Semantics(
      container: true,
      liveRegion: live,
      checked: checked,
      label: label,
      child: const SizedBox(height: 40, width: 100),
    );

    testWidgets('hears a new node, and one that has another label', (
      tester,
    ) async {
      final ear = PhoneEar(tester);
      for (final label in ['One', 'One', 'Two', '', 'Two']) {
        await ear.show(page(region(label)));
      }
      expect(ear.android, ['One', 'Two', 'Two']);
      expect(ear.ios, ['One', 'Two', 'Two']);
      ear.dispose();
    });

    testWidgets('hears one that becomes live on iOS only', (tester) async {
      final ear = PhoneEar(tester);
      for (final live in [false, true, true, false, true]) {
        await ear.show(page(region('One', live: live)));
      }
      expect(ear.android, isEmpty);
      expect(ear.ios, ['One', 'One']);
      ear.dispose();
    });

    testWidgets(
      'takes one that turns into something else for new on iOS only',
      (tester) async {
        final ear = PhoneEar(tester);
        await ear.show(page(region('One')));
        await ear.show(page(region('One', checked: false)));
        await ear.show(page(region('One', checked: true)));
        expect(ear.android, ['One']);
        expect(ear.ios, ['One', 'One']);
        ear.dispose();
      },
    );

    testWidgets('passes over a hidden one on Android, keeps its label, and '
        'forgets what is gone', (tester) async {
      final ear = PhoneEar(tester);
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      Widget at(String label) => page(
        ListView(
          controller: scroll,
          children: [
            const SizedBox(height: 625),
            region(label),
            const SizedBox(height: 2000),
          ],
        ),
      );
      await ear.show(at('One'));
      expect(ear.android, isEmpty);
      expect(ear.ios, ['One']);
      scroll.jumpTo(250);
      await ear.pass(frames: 1);
      expect(ear.android, isEmpty);
      await ear.show(at('Two'));
      expect(ear.android, ['Two']);
      // Far away it is gone, and back in sight at once it is a new node.
      scroll.jumpTo(2000);
      await ear.pass(frames: 1);
      expect(allAnnouncedAs(tester, 'Two'), isEmpty);
      scroll.jumpTo(250);
      await ear.pass(frames: 1);
      expect(ear.android, ['Two', 'Two']);
      expect(ear.ios, ['One', 'Two', 'Two']);
      ear.dispose();
    });
  });
}
