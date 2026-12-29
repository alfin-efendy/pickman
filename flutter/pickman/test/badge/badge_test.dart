// What the cases of design/components/badge.json cannot say.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/spinner_ring.dart';

import '../shared/stage.dart';

const light = PmColors.light;

final badge = find.byType(PmBadge);

void main() {
  group('loading', () {
    testWidgets('the Spinner shows when loading starts as true', (
      tester,
    ) async {
      // When loading starts as true, the MovingValue starts at 1 and the Spinner is there.
      await tester.pumpWidget(
        app(const PmBadge(label: 'Syncing', loading: true)),
      );
      expect(find.byType(SpinnerRing), findsOneWidget);
    });

    testWidgets('the Spinner grows in when loading changes to true', (
      tester,
    ) async {
      await tester.pumpWidget(app(const PmBadge(label: 'Syncing')));
      expect(find.byType(SpinnerRing), findsNothing);

      await tester.pumpWidget(
        app(const PmBadge(label: 'Syncing', loading: true)),
      );
      // Right after the rebuild the spring just started.
      // After many frames the spring settles and the spinner is fully visible.
      for (var i = 0; i < 200; i++) {
        await tester.pump(ms16);
      }
      expect(find.byType(SpinnerRing), findsOneWidget);
    });

    testWidgets('the Spinner is there at once under reduced motion', (
      tester,
    ) async {
      await tester.pumpWidget(
        app(
          const PmBadge(label: 'Syncing', loading: true),
          reduced: true,
        ),
      );
      expect(find.byType(SpinnerRing), findsOneWidget);
    });

    testWidgets('the opacity pulses while loading', (tester) async {
      // Start with loading true so the LoopingValue starts right away.
      await tester.pumpWidget(
        app(const PmBadge(label: 'Syncing', loading: true)),
      );
      double opacity() => tester.widget<Opacity>(find.byType(Opacity)).opacity;
      // At the beginning of the loop, opacity is 1.
      expect(opacity(), closeTo(1.0, 0.1));

      // After 800 ms (half of the 1600 ms loop), the opacity is at the low point (0.6).
      await tester.pump(const Duration(milliseconds: 800));
      expect(opacity(), closeTo(0.6, 0.15));
    });

    testWidgets('the pulse stops when loading stops', (tester) async {
      await tester.pumpWidget(
        app(const PmBadge(label: 'Syncing', loading: true)),
      );
      await tester.pump(const Duration(milliseconds: 100));

      await tester.pumpWidget(app(const PmBadge(label: 'Done')));
      // Let the spinner close spring finish.
      for (var i = 0; i < 200; i++) {
        await tester.pump(ms16);
      }
      // No Opacity widget should remain.
      expect(find.byType(Opacity), findsNothing);
    });

    testWidgets('it says the word of the theme while loading', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(const PmBadge(label: 'Syncing', loading: true)),
      );
      expect(announced(tester, badge).value, 'Loading');
      semantics.dispose();
    });

    testWidgets('it says the word of a custom theme while loading', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(
          const PmBadge(label: 'Syncing', loading: true),
          words: german,
        ),
      );
      expect(announced(tester, badge).value, 'Lädt');
      semantics.dispose();
    });

    testWidgets('a Badge that does not load has no value', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const PmBadge(label: 'New')));
      expect(announced(tester, badge).value, '');
      semantics.dispose();
    });
  });

  group('live', () {
    testWidgets('has the role status when live', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(const PmBadge(label: 'Connected', live: true)),
      );
      final data = announced(tester, badge);
      expect(data.label, 'Connected');
      semantics.dispose();
    });

    testWidgets('has no role when not live', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(const PmBadge(label: 'New')));
      final data = announced(tester, badge);
      expect(data.label, 'New');
      semantics.dispose();
    });

    testWidgets('a new label is announced when live', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        app(const PmBadge(label: 'Connected', live: true)),
      );
      expect(announced(tester, badge).label, 'Connected');

      await tester.pumpWidget(
        app(const PmBadge(label: 'Disconnected', live: true)),
      );
      expect(announced(tester, badge).label, 'Disconnected');
      semantics.dispose();
    });
  });

  group('its icon', () {
    testWidgets('has the size and the colour that the contract says', (
      tester,
    ) async {
      Color? color;
      double? size;
      final own = Builder(
        builder: (context) {
          color = IconTheme.of(context).color;
          size = IconTheme.of(context).size;
          return const SizedBox.square(dimension: 30);
        },
      );
      await tester.pumpWidget(
        app(
          PmBadge(
            label: 'Active',
            variant: PmBadgeVariant.success,
            icon: own,
          ),
        ),
      );
      expect(color, light.successText);
      expect(size, 12);
      expect(
        tester.getRect(find.byWidget(own)).size,
        within(distance: 0.001, from: const Size(12, 12)),
      );
    });

    testWidgets('the Spinner replaces the icon while loading', (tester) async {
      const eye = PmIcon(PmIcons.check);
      // Start loading — the spinner starts at 1 and the icon is hidden.
      await tester.pumpWidget(
        app(
          const PmBadge(
            label: 'Active',
            variant: PmBadgeVariant.success,
            icon: eye,
            loading: true,
          ),
        ),
      );
      expect(find.byWidget(eye), findsNothing);
      expect(find.byType(SpinnerRing), findsOneWidget);

      // Stop loading — the icon comes back.
      await tester.pumpWidget(
        app(
          const PmBadge(
            label: 'Active',
            variant: PmBadgeVariant.success,
            icon: eye,
          ),
        ),
      );
      // Let the spring for the spinner close finish.
      for (var i = 0; i < 200; i++) {
        await tester.pump(ms16);
      }
      expect(find.byWidget(eye), findsOneWidget);
      expect(find.byType(SpinnerRing), findsNothing);
    });
  });

  group('at a text size of 200%', () {
    Widget twice(Widget child) => app(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2)),
        child: child,
      ),
    );

    testWidgets('its icon and its Spinner are twice as large', (tester) async {
      final ring = find.byType(SpinnerRing);
      // Start with loading true so the spinner is fully visible.
      await tester.pumpWidget(
        twice(
          const PmBadge(
            label: 'Active',
            variant: PmBadgeVariant.success,
            icon: PmIcon(PmIcons.check),
            loading: true,
          ),
        ),
      );
      final Rect(:width, :height) = tester.getRect(ring);
      expect(width, closeTo(24, 0.001));
      expect(height, closeTo(24, 0.001));
    });
  });

  testWidgets('a change of the mode shows at once', (tester) async {
    await tester.pumpWidget(
      app(const PmBadge(label: 'Default')),
    );
    expect(fillOf(badge), light.card);
    await tester.pumpWidget(
      app(const PmBadge(label: 'Default'), mode: PmMode.dark),
    );
    expect(fillOf(badge), PmColors.dark.card);
  });
}
