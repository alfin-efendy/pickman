// What the pill repeats of the drawing of an icon: its shape, its effects and the colours of its own.

import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import 'stage.dart';

const light = PmColors.light;
const own = Color(0xFF123456);

void main() {
  /// The colour in the middle of [icon] while its item is chosen, and while it is not.
  Future<({Color on, Color off})> shownOf(
    WidgetTester tester,
    Widget icon,
  ) async {
    Future<Color> middle(String chosen) async {
      await tester.pumpWidget(
        app(
          PmToggleGroup(
            label: 'Icons',
            items: [
              PmToggleGroupItem(
                value: 'it',
                label: 'It',
                icon: KeyedSubtree(key: const ValueKey('icon'), child: icon),
              ),
              const PmToggleGroupItem(value: 'other', label: 'Other'),
            ],
            value: chosen,
          ),
        ),
      );
      await tester.pumpAndSettle();
      final place = tester.getRect(find.byKey(const ValueKey('icon')));
      return (await shownBy(tester)).at(place.center);
    }

    final off = await middle('other');
    final on = await middle('it');
    // The copy has changed nothing of the icon itself.
    expect(await middle('other'), off);
    return (on: on, off: off);
  }

  for (final MapEntry(key: name, value: icon) in <String, Widget>{
    'one that is cut': const ClipOval(child: BoxIcon()),
    'one that turns alone in what is cut': ClipRect(
      child: RepaintBoundary(
        child: Transform.rotate(angle: 0.5, child: const BoxIcon()),
      ),
    ),
    'one with a blur': ImageFiltered(
      imageFilter: ui.ImageFilter.blur(sigmaX: 1, sigmaY: 1),
      child: const BoxIcon(),
    ),
    'one that asks for its room': LayoutBuilder(
      builder: (_, _) => const SizedBox.square(dimension: 16, child: BoxIcon()),
    ),
  }.entries) {
    testWidgets('$name takes the colour of the pill', (tester) async {
      final shown = await shownOf(tester, icon);
      expect(shown, (on: light.primaryOn, off: light.mutedForeground));
    });
  }

  testWidgets(
    'the copy leaves the original clip, transform and filter attached',
    (tester) async {
      final clip = GlobalKey();
      final turn = GlobalKey();
      final tint = GlobalKey();
      final icon = ClipRRect(
        key: clip,
        borderRadius: BorderRadius.circular(8),
        child: Transform.rotate(
          key: turn,
          angle: 0.5,
          child: ColorFiltered(
            key: tint,
            colorFilter: const ColorFilter.mode(own, BlendMode.srcIn),
            child: const RepaintBoundary(child: BoxIcon()),
          ),
        ),
      );
      expect(await shownOf(tester, icon), (on: own, off: own));
      for (final key in [clip, turn, tint]) {
        final object = tester.renderObject<RenderObject>(find.byKey(key));
        expect(object.debugLayer?.attached, isTrue, reason: '$object');
      }
    },
  );

  testWidgets('one that is dimmed is dimmed there too', (tester) async {
    for (final icon in [
      const Opacity(opacity: 0.5, child: BoxIcon()),
      const FadeTransition(
        opacity: AlwaysStoppedAnimation(0.5),
        child: BoxIcon(),
      ),
    ]) {
      final (:on, :off) = await shownOf(tester, icon);
      double half(Color one, Color other) => (one.r + other.r) / 2;
      expect(on.r, closeTo(half(light.primaryOn, light.primaryFill), 0.01));
      expect(off.r, closeTo(half(light.mutedForeground, light.card), 0.01));
    }
  });

  testWidgets('one with a colour of its own keeps it', (tester) async {
    for (final icon in [
      const BoxIcon(color: own),
      const Text('X', style: TextStyle(color: own)),
      const ColorFiltered(
        colorFilter: ColorFilter.mode(own, BlendMode.srcIn),
        child: BoxIcon(),
      ),
      ShaderMask(
        blendMode: BlendMode.srcIn,
        shaderCallback: const LinearGradient(colors: [own, own]).createShader,
        child: const BoxIcon(),
      ),
    ]) {
      expect(await shownOf(tester, icon), (on: own, off: own));
    }
  });

  testWidgets('an image keeps its colours, unless it is drawn in that of the '
      'text', (tester) async {
    final image = (await tester.runAsync(() {
      final recorder = ui.PictureRecorder();
      Canvas(recorder).drawColor(own, BlendMode.src);
      return recorder.endRecording().toImage(16, 16);
    }))!;
    addTearDown(image.dispose);
    expect(await shownOf(tester, RawImage(image: image)), (on: own, off: own));
    final tinted = Builder(
      builder: (context) =>
          RawImage(image: image, color: IconTheme.of(context).color),
    );
    expect(await shownOf(tester, tinted), (
      on: light.primaryOn,
      off: light.mutedForeground,
    ));
  });
}
