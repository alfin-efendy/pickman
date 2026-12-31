// What a picture shows, proven with trial examples in a few plain colours.

import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/spring.dart';
import 'package:pickman/src/theme/looping.dart';
import 'package:pickman/src/theme/moving.dart';
import 'package:pickman/src/theme/shadow.dart';
import 'package:pickman_gallery/mounts.g.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'picture.dart';
import 'trial_page.dart';

const _red = Color(0xFFFF0000);
const _green = Color(0xFF00FF00);
const _blue = Color(0xFF0000FF);

/// A picture that was made, to look at its pixels.
class Seen {
  Seen(this.width, this.height, this._pixels);

  final int width;
  final int height;
  final ByteData _pixels;

  Color? at(double x, double y) {
    if (x >= width || y >= height) return null;
    final from = (y.floor() * width + x.floor()) * 4;
    final [red, green, blue, alpha] = [
      for (var part = 0; part < 4; part++) _pixels.getUint8(from + part),
    ];
    return Color.fromARGB(alpha, red, green, blue);
  }

  /// The different colours in this piece of it.
  Set<Color?> colorsIn(Rect piece) => {
    for (var y = piece.top; y < piece.bottom; y++)
      for (var x = piece.left; x < piece.right; x++) at(x, y),
  };
}

Future<Seen> see(
  WidgetTester tester,
  GalleryExample example, {
  PmMode mode = PmMode.light,
  double scale = 1,
}) async {
  final png = await pictureOf(
    tester,
    example,
    contract: trial,
    mode: mode,
    scale: scale,
  );
  final seen = await tester.runAsync(() async {
    final codec = await ui.instantiateImageCodec(png);
    final image = (await codec.getNextFrame()).image;
    return Seen(image.width, image.height, (await image.toByteData())!);
  });
  return seen!;
}

/// Where the example begins: 16 from the edges of a phone.
const _edge = 16.0;

/// The middle of a [Control] that stands there.
const _x = _edge + 50;
const _y = _edge + 24;

/// As large as a [Control], red at rest, green under the finger, and blue while `checked` holds.
Widget pressable(Json options, Emit emit) {
  var down = false;
  return StatefulBuilder(
    builder: (context, setState) => ColoredBox(
      color: options['checked'] == true
          ? _blue
          : down
          ? _green
          : _red,
      child: Control(
        onDown: () => setState(() => down = true),
        onUp: () => setState(() => down = false),
        onPress: () => emit('onCheckedChange', true),
      ),
    ),
  );
}

void main() {
  testWidgets('shows an example without steps as it stands', (tester) async {
    final seen = await see(tester, exampleOf(pressable));
    expect(seen.at(_x, _y), _red);
  });

  testWidgets('shows the state after the steps', (tester) async {
    for (final steps in const [
      [
        {'press': 'control'},
      ],
      [
        {
          'set': {'checked': true},
        },
      ],
      // A hold that is not the last step ends as every press does.
      [
        {
          'hold': {'part': 'control', 'ms': 50},
        },
        {'wait': 100},
      ],
    ]) {
      final seen = await see(tester, exampleOf(pressable, {'do': steps}));
      expect(seen.at(_x, _y), _blue, reason: '$steps');
    }
  });

  testWidgets('shows a part held down when the last step holds it', (
    tester,
  ) async {
    final seen = await see(
      tester,
      exampleOf(pressable, const {
        'do': [
          {
            'hold': {'part': 'control', 'ms': 500},
          },
        ],
      }),
    );
    expect(seen.at(_x, _y), _green);
  });

  testWidgets('shows a text in the clipboard, which the system tells of', (
    tester,
  ) async {
    final seen = await see(tester, exampleOf((_, _) => const _Pasteable()));
    expect(seen.at(_x, _y), _blue);
  });

  group('no other answer looks like that one:', () {
    testWidgets('another question to the system has none', (tester) async {
      for (final ask in <Future<bool> Function()>[
        () async =>
            await SystemChannels.platform.invokeMethod<Object?>(
              'Clipboard.hasSomething',
            ) ==
            null,
        () async => await Clipboard.getData(Clipboard.kTextPlain) == null,
      ]) {
        final seen = await see(
          tester,
          exampleOf((_, _) => _Pasteable(ask: ask)),
        );
        expect(seen.at(_x, _y), _red);
      }
    });

    for (final (answer, color) in [(null, _red), (false, _green)]) {
      testWidgets('the system says $answer', (tester) async {
        final messenger = tester.binding.defaultBinaryMessenger;
        if (answer != null) {
          messenger.setMockMethodCallHandler(
            SystemChannels.platform,
            (_) async => {'value': answer},
          );
          addTearDown(
            () => messenger.setMockMethodCallHandler(
              SystemChannels.platform,
              null,
            ),
          );
        }
        await tester.pumpWidget(const _Pasteable());
        await tester.pump();
        await tester.pump();
        final box = tester.widget<ColoredBox>(find.byType(ColoredBox));
        expect(box.color, color);
      });
    }
  });

  testWidgets('shows all motion at its end', (tester) async {
    final example = exampleOf((_, _) => const _OnItsWay());
    final seen = await see(tester, example);
    expect(seen.at(_edge + 5, _y), PmColors.light.background);
    expect(seen.at(_edge + 205, _y), _red);
  });

  testWidgets('shows the start of a movement that never ends', (tester) async {
    for (final steps in const <List<Object?>>[
      [],
      [
        {'press': 'control'},
      ],
    ]) {
      final seen = await see(
        tester,
        exampleOf((_, _) => const _OnItsWay(forEver: true), {
          'moves': true,
          'do': steps,
        }),
      );
      expect(seen.at(_edge + 5, _y), _red, reason: '$steps');
      expect(seen.at(_edge + 205, _y), PmColors.light.background);
    }
  });

  testWidgets('has the size of a phone or of the window of its example', (
    tester,
  ) async {
    Future<(int, int)> size(Json example, {double scale = 1}) async {
      final seen = await see(
        tester,
        exampleOf(pressable, example),
        scale: scale,
      );
      expect(seen.at(_x * scale, _y * scale), _red);
      return (seen.width, seen.height);
    }

    const own = {
      'window': {'width': 320, 'height': 200},
    };
    expect(await size(const {}), (390, 812));
    expect(await size(own), (320, 200));
    expect(await size(own, scale: 2), (640, 400));
  });

  testWidgets('shows its example and nothing else, on a page of its mode', (
    tester,
  ) async {
    for (final (mode, colors) in [
      (PmMode.light, PmColors.light),
      (PmMode.dark, PmColors.dark),
    ]) {
      final seen = await see(tester, exampleOf(pressable), mode: mode);
      expect(seen.at(_x, _y), _red);
      // Above, beside and below it.
      for (final piece in const [
        Rect.fromLTWH(0, 0, 390, _edge),
        Rect.fromLTWH(_edge + 100, 0, 390 - _edge - 100, 812),
        Rect.fromLTWH(0, _edge + 48, 390, 812 - _edge - 48),
      ]) {
        expect(seen.colorsIn(piece), {colors.background});
      }
    }
  });

  testWidgets('draws shadows, which tests leave out', (tester) async {
    final shadow = PmShadow.base.dialog;
    final seen = await see(
      tester,
      exampleOf(
        (_, _) => Container(
          width: 100,
          height: 48,
          decoration: BoxDecoration(
            color: _red,
            boxShadow: [boxShadow(shadow)],
          ),
        ),
      ),
    );
    // Without it, the shadow has no blur: a block of one colour.
    final below = Rect.fromLTWH(_x, _edge + 48, 1, shadow.offsetY);
    expect(seen.colorsIn(below), hasLength(greaterThan(4)));
  });

  testWidgets('draws the letters of the kit, and tests draw boxes', (
    tester,
  ) async {
    Future<Seen> letter(String text) => see(
      tester,
      exampleOf(
        (_, _) => Builder(
          builder: (context) =>
              Text(text, style: PmTheme.of(context).text.display),
        ),
      ),
    );
    // In a font of boxes the slim letter is as wide as the wide one.
    const right = Rect.fromLTWH(_edge + 14, _edge, 6, 36);
    expect((await letter('l')).colorsIn(right), hasLength(1));
    expect((await letter('m')).colorsIn(right), hasLength(greaterThan(1)));
  });

  testWidgets('hides the caret of a text field', (tester) async {
    final seen = await see(
      tester,
      exampleOf((_, emit) => Writing(emit: emit), const {
        'do': [
          {'focus': 'control'},
        ],
      }),
    );
    expect(seen.colorsIn(const Rect.fromLTWH(0, 0, 390, 100)), {
      PmColors.light.background,
    });
  });

  testWidgets('hides the caret that a text field of the kit draws', (
    tester,
  ) async {
    final seen = await see(
      tester,
      exampleOf((_, _) => const PmTextarea(label: 'Notes'), const {
        'do': [
          {'focus': 'control'},
        ],
      }),
    );
    // Where the first letter would be, inside its padding.
    const inside = Rect.fromLTWH(_edge + 8, _edge + 12, 20, 16);
    expect(seen.colorsIn(inside), {PmColors.light.background});
  });

  for (final (name, mount, steps, reason)
      in <(String, Mount, List<Json>, String)>[
        (
          'whose step cannot be taken',
          pressable,
          const [
            {'press': 'panel'},
          ],
          'step {press: panel}: there is no part panel on the screen',
        ),
        (
          'that moves for ever and does not say so',
          (_, _) =>
              Living((vsync) => (vsync.createTicker((_) {})..start()).dispose),
          const [],
          'something still moves after 10 s',
        ),
      ]) {
    testWidgets('an example $name makes no picture', (tester) async {
      Object? fault;
      try {
        await see(tester, exampleOf(mount, {'do': steps}));
      } catch (error) {
        fault = error;
      }
      expect(
        '$fault',
        contains('the example trial cannot be pictured: $reason'),
      );
    });
  }
}

/// Red until the system says what the clipboard holds, green without a text and blue with one.
class _Pasteable extends StatefulWidget {
  const _Pasteable({this.ask = Clipboard.hasStrings});

  final Future<bool> Function() ask;

  @override
  State<_Pasteable> createState() => _PasteableState();
}

class _PasteableState extends State<_Pasteable> {
  var _color = _red;

  @override
  void initState() {
    super.initState();
    widget.ask().then((has) => setState(() => _color = has ? _blue : _green));
  }

  @override
  Widget build(BuildContext context) =>
      ColoredBox(color: _color, child: const SizedBox(width: 100, height: 48));
}

/// A red box that begins at the start of the page and goes 200 to the right, once or for ever.
class _OnItsWay extends StatefulWidget {
  const _OnItsWay({this.forEver = false});

  final bool forEver;

  @override
  State<_OnItsWay> createState() => _OnItsWayState();
}

class _OnItsWayState extends State<_OnItsWay> with TickerProviderStateMixin {
  static const _evenly = PmCubic(0, 0, 1, 1);
  static const _time = Duration(milliseconds: 300);

  LoopingValue? _loop;
  MovingValue? _once;

  @override
  void initState() {
    super.initState();
    if (widget.forEver) {
      _loop = LoopingValue(this, const [0, 200], _time, _evenly);
    } else {
      _once = MovingValue(this, 0, MovingKind.place)
        ..to(200, const PmTimed(duration: _time, curve: _evenly));
    }
  }

  @override
  void dispose() {
    _loop?.dispose();
    _once?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ValueListenable<double> place = _loop ?? _once!;
    return Stack(
      children: [
        ValueListenableBuilder(
          valueListenable: place,
          builder: (_, value, child) =>
              Transform.translate(offset: Offset(value, 0), child: child),
          child: const ColoredBox(
            color: _red,
            child: SizedBox(width: 10, height: 48),
          ),
        ),
        const Control(),
      ],
    );
  }
}
