// A panel keeps clear of what a phone puts into its corners and edges: the notch, the status bar and the bar
// at the lower edge.

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

import '../shared/stage.dart';
import 'application.dart';

void main() {
  Rect panel(WidgetTester tester) => tester.getRect(find.byType(PanelBody));
  Rect trigger(WidgetTester tester) => tester.getRect(button('Settings'));

  /// A phone of this size with these safe areas, whose page runs under them. [keyboard] is as high as the
  /// keyboard on it.
  Future<void> show(
    WidgetTester tester, {
    required Size size,
    required FakeViewPadding safe,
    double keyboard = 0,
    required Offset at,
    PmPopoverSide side = PmPopoverSide.bottom,
    PmPopoverAlign align = PmPopoverAlign.start,
    Size content = const Size(100, 40),
  }) async {
    sizeWindow(tester, size);
    tester.view
      ..viewPadding = safe
      // As a system gives it: the keyboard covers the lower safe area.
      ..padding = FakeViewPadding(
        left: safe.left,
        top: safe.top,
        right: safe.right,
        bottom: keyboard > safe.bottom ? 0 : safe.bottom,
      )
      ..viewInsets = FakeViewPadding(bottom: keyboard);
    await tester.pumpWidget(
      page(
        Stack(
          children: [
            Positioned(
              left: at.dx,
              top: at.dy,
              child: Setting(
                open: true,
                side: side,
                align: align,
                content: box(content.width, content.height),
              ),
            ),
          ],
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  const upright = Size(390, 812);
  const ofUpright = FakeViewPadding(top: 44, bottom: 34);

  testWidgets('at the upper edge, also when the trigger lies in there', (
    tester,
  ) async {
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      at: const Offset(20, 60),
      side: PmPopoverSide.right,
      align: PmPopoverAlign.end,
    );
    expect(trigger(tester).bottom, 108);
    expect(panel(tester).top, 44 + 8);
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      at: const Offset(20, -30),
    );
    expect(trigger(tester).bottom, 18);
    expect(panel(tester).top, 44 + 8);
  });

  testWidgets('at the lower edge', (tester) async {
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      at: const Offset(20, 400),
      content: const Size(100, 700),
    );
    // Below its trigger there is less room than above it.
    expect(panel(tester).top, 44 + 8);
    expect(panel(tester).bottom, 400 - 8);
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      at: const Offset(20, 200),
      content: const Size(100, 700),
    );
    expect(panel(tester).top, 248 + 8);
    expect(panel(tester).bottom, 812 - 34 - 8);
  });

  testWidgets('and above the keyboard, which covers the lower one', (
    tester,
  ) async {
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      keyboard: 300,
      at: const Offset(20, 200),
      content: const Size(100, 700),
    );
    expect(panel(tester).top, 248 + 8);
    expect(panel(tester).bottom, 812 - 300 - 8);
    await show(
      tester,
      size: upright,
      safe: ofUpright,
      keyboard: 300,
      at: const Offset(20, 780),
      content: const Size(100, 700),
    );
    expect(panel(tester).top, 44 + 8);
    expect(panel(tester).bottom, 812 - 300 - 8);
  });

  testWidgets('and in what they leave of a phone that is held across', (
    tester,
  ) async {
    // Between the notch and the keyboard 64 are left, 16 more than the trigger is high.
    for (final (content, top) in [(400.0, 28.0), (4.0, 40.0)]) {
      await show(
        tester,
        size: const Size(812, 390),
        safe: const FakeViewPadding(top: 20, bottom: 21),
        keyboard: 306,
        at: const Offset(100, 28),
        content: Size(100, content),
      );
      expect(trigger(tester), const Rect.fromLTWH(100, 28, 152, 48));
      expect(panel(tester).top, top);
      expect(panel(tester).bottom, 390 - 306 - 8);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('sideways, on a phone that is held across', (tester) async {
    const across = Size(812, 390);
    const safe = FakeViewPadding(left: 44, right: 44, bottom: 21);
    await show(tester, size: across, safe: safe, at: const Offset(4, 100));
    expect(panel(tester).left, 44 + 8);
    await show(tester, size: across, safe: safe, at: const Offset(740, 100));
    expect(panel(tester).right, 812 - 44 - 8);
    await show(
      tester,
      size: across,
      safe: safe,
      at: const Offset(-130, 100),
      side: PmPopoverSide.right,
    );
    expect(trigger(tester).right, inExclusiveRange(0, 36));
    expect(panel(tester).left, 44 + 8);
    // As wide as there is room, and not into the notch.
    await show(
      tester,
      size: const Size(360, 390),
      safe: safe,
      at: const Offset(100, 100),
      content: const Size(400, 40),
    );
    expect(panel(tester).left, 44 + 8);
    expect(panel(tester).right, 360 - 44 - 8);
  });
}
