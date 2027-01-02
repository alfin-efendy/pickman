// What the tests of the handles and of the toolbar of a text field share.

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/shared/selection_layer.dart';

import 'stage.dart';
import 'text_stage.dart';

/// Makes an Input or a Textarea with the options that they share.
typedef Make = Widget Function({
  Key? key,
  String? label,
  String value,
  ValueChanged<String>? onValueChange,
  bool readOnly,
  bool invalid,
  bool disabled,
  FocusNode? focusNode,
});

const fields = <String, Make>{
  'PmInput': PmInput.new,
  'PmTextarea': PmTextarea.new,
};

const name = 'Alfina Kusumawardhani';

/// The size of a drop, and how far the toolbar stands from the selection.
const drop = 20.0;
const gap = 8.0;

Finder part(String name) => find.byWidgetPredicate(
  (one) => one is Part && (one.name == name || one.name.startsWith('$name/')),
);

/// A button of the toolbar.
Finder word(String label) =>
    find.descendant(of: part('toolbar'), matching: find.text(label));

extension Tools on WidgetTester {
  /// The drops on the screen, from the start of the text to its end.
  List<Rect> get handles => [
    for (final element in part('handle').evaluate())
      getRect(find.byElementPredicate((one) => one == element)),
  ];

  /// Where the toolbar is, or null without one.
  Rect? get toolbar =>
      part('toolbar').evaluate().isEmpty ? null : getRect(part('toolbar'));

  /// Where a press arrives at a handle, found by pressing: at the one at the start of the selection, or at the one
  /// at its end, up to a point of 2. When it [isWhole] it is a rectangle without a hole.
  Rect reachOf({required bool isStart, bool isWhole = true}) {
    const step = 2.0;
    final all = handles;
    var near = Offset.zero & (view.physicalSize / view.devicePixelRatio);
    // Further away there is none, and a press costs some time.
    if (all.length == 2) {
      near = near.intersect(all[isStart ? 0 : 1].inflate(40));
    }
    Rect? reach;
    var points = 0;
    double first(double edge) => (edge / step).floor() * step + step / 2;
    for (var x = first(near.left); x < near.right; x += step) {
      for (var y = first(near.top); y < near.bottom; y += step) {
        final path = hitTestOnBinding(Offset(x, y)).path;
        if (!path.any((at) => at is HandleEntry && at.isStart == isStart)) {
          continue;
        }
        points++;
        final point = Rect.fromLTWH(x - 1, y - 1, step, step);
        reach = reach?.expandToInclude(point) ?? point;
      }
    }
    if (reach == null) return Rect.zero;
    if (!isWhole) return reach;
    expect(
      points * step * step,
      closeTo(reach.width * reach.height, 1),
      reason: 'without a hole',
    );
    return reach;
  }

  /// A point of [target] in the press area of a handle and not on its drop.
  Offset besideDrop(Rect target, {required bool isStart}) {
    final drop = handles[isStart ? 0 : 1];
    final shared = reachOf(isStart: isStart).intersect(target);
    expect(shared.width > 0 && shared.height > 0, isTrue);
    for (final point in [
      shared.topCenter + const Offset(0, 2),
      shared.bottomCenter - const Offset(0, 2),
      shared.centerRight - const Offset(2, 0),
    ]) {
      if (!drop.inflate(1).contains(point)) return point;
    }
    throw TestFailure('the drop covers all of it');
  }

  /// The words in the toolbar, in the order in which they are read.
  List<String> get words => [
    for (final text in widgetList<Text>(
      find.descendant(of: part('toolbar'), matching: find.byType(Text)),
    ))
      text.data!,
  ];

  /// Where the letters from one index to another stand, in the first line.
  Rect letters(int from, int to) =>
      letterAt(from.toDouble()) - const Offset(0, line / 2) &
      Size((to - from) * letter, line);

  /// Selects the word at [index] as with a finger that rests on it.
  Future<void> selectWordAt(double index) async {
    await longPressAt(letterAt(index));
    await settleAll();
  }

  /// Lets a tap pass that might become a double one, and every movement.
  Future<void> settleAll() async {
    await pump();
    await pump(kDoubleTapTimeout);
    await pumpAndSettle();
  }

  Future<void> twiceAt(
    Offset at, {
    PointerDeviceKind by = PointerDeviceKind.touch,
  }) async {
    await tapAt(at, kind: by);
    await pump(ms50);
    await tapAt(at, kind: by);
    await settleAll();
  }

  /// Presses a button of the toolbar, which may have to scroll for it.
  Future<void> choose(String label) async {
    await ensureVisible(word(label));
    await pump();
    await tap(word(label));
    await settleAll();
  }

  /// Takes a handle at the middle of its drop, or [beside] it.
  Future<TestGesture> grab(int handle, {Offset beside = Offset.zero}) async {
    final finger = await startGesture(handles[handle].center + beside);
    await pump(ms50);
    return finger;
  }
}
