// A press that was cancelled once does not come back: a control is disabled and enabled again while the user
// holds it, or was still disabled when the press began. The next press counts at once.

import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/look.dart';
import 'package:pickman/src/shared/press.dart';

import 'stage.dart';

typedef _Make = Widget Function(bool off, VoidCallback told);

const _kinds = <String, _Make>{
  'Button': _button,
  'Button that loads': _loading,
  'Switch': _switch,
  'Toggle': _toggle,
  'Checkbox': _checkbox,
  'Radio Group': _radioGroup,
  'Toggle Group': _toggleGroup,
  'Tabs': _tabs,
  'trigger of a Popover': _popover,
};

Widget _button(bool off, VoidCallback told) =>
    PmButton(label: 'Two', disabled: off, onPress: told);
Widget _loading(bool off, VoidCallback told) =>
    PmButton(label: 'Two', loading: off, onPress: told);
Widget _switch(bool off, VoidCallback told) =>
    PmSwitch(label: 'Two', disabled: off, onCheckedChange: (_) => told());
Widget _toggle(bool off, VoidCallback told) =>
    PmToggle(label: 'Two', disabled: off, onPressedChange: (_) => told());
Widget _checkbox(bool off, VoidCallback told) =>
    PmCheckbox(label: 'Two', disabled: off, onCheckedChange: (_) => told());
Widget _radioGroup(bool off, VoidCallback told) => PmRadioGroup(
  label: 'Group',
  value: 'one',
  disabled: off,
  items: const [
    PmRadioGroupItem(value: 'one', label: 'One'),
    PmRadioGroupItem(value: 'two', label: 'Two'),
  ],
  onValueChange: (_) => told(),
);
Widget _toggleGroup(bool off, VoidCallback told) => PmToggleGroup(
  label: 'Group',
  value: 'one',
  disabled: off,
  items: const [
    PmToggleGroupItem(value: 'one', label: 'One'),
    PmToggleGroupItem(value: 'two', label: 'Two'),
  ],
  onValueChange: (_) => told(),
);
Widget _tabs(bool off, VoidCallback told) => PmTabs(
  label: 'Group',
  value: 'one',
  items: [
    const PmTabsItem(value: 'one', label: 'One'),
    PmTabsItem(value: 'two', label: 'Two', disabled: off),
  ],
  onValueChange: (_) => told(),
);
Widget _popover(bool off, VoidCallback told) => PmPopover(
  open: false,
  label: 'More',
  trigger: PmButton(label: 'Two', disabled: off),
  content: const SizedBox(width: 40, height: 40),
  onOpenChange: (_) => told(),
);

void main() {
  /// The last control of a kind: the second entry of a group.
  final control = find.byType(Pressable).last;

  for (final MapEntry(key: kind, value: make) in _kinds.entries) {
    late int told;
    setUp(() => told = 0);
    Future<void> show(WidgetTester tester, {required bool off}) =>
        tester.pumpWidget(app(make(off, () => told++)));

    for (final pointer in [PointerDeviceKind.mouse, PointerDeviceKind.touch]) {
      for (final isOffFirst in [false, true]) {
        testWidgets('a $kind that was off for a moment while a ${pointer.name} '
            'held it does nothing${isOffFirst ? ', also when it was off '
                      'before' : ''}', (tester) async {
          await show(tester, off: isOffFirst);
          final gesture = await tester.startGesture(
            tester.getCenter(control),
            kind: pointer,
          );
          await tester.pump(ms50);
          if (!isOffFirst) await show(tester, off: true);
          await show(tester, off: false);
          await gesture.up();
          await tester.pumpAndSettle();
          expect(told, 0);
          await tester.tap(control, kind: pointer);
          await tester.pumpAndSettle();
          expect(told, 1);
        });
      }
    }

    testWidgets('a $kind that was off for a moment while a key held it does '
        'nothing more', (tester) async {
      for (final isOffFirst in [false, true]) {
        told = 0;
        await show(tester, off: false);
        await tab(tester);
        if (kind.contains('Group')) {
          await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
          await tester.pump();
          told = 0;
        }
        await show(tester, off: isOffFirst);
        await tester.sendKeyDownEvent(LogicalKeyboardKey.space);
        final before = told;
        if (isOffFirst) expect(before, 0);
        if (!isOffFirst) await show(tester, off: true);
        await show(tester, off: false);
        await tester.sendKeyRepeatEvent(LogicalKeyboardKey.space);
        await tester.sendKeyUpEvent(LogicalKeyboardKey.space);
        await tester.pumpAndSettle();
        expect(told, before);
        await tester.pumpWidget(const SizedBox());
      }
    });
  }

  testWidgets('a control that went down while it was off does not look '
      'pressed when it is on', (tester) async {
    final seen = <Set<LookState>>[];
    Widget box({required bool off}) => app(
      Pressable(
        least: 48,
        disabled: off,
        semantics: const SemanticsProperties(label: 'Box', button: true),
        onPress: () {},
        builder: (_, states) {
          seen.add(states);
          return const SizedBox.square(dimension: 48);
        },
      ),
    );
    await tester.pumpWidget(box(off: true));
    final gesture = await tester.startGesture(tester.getCenter(control));
    await tester.pump(ms50);
    await tester.pumpWidget(box(off: false));
    await gesture.moveBy(const Offset(2, 0));
    await tester.pump();
    expect(seen.last, isNot(contains(LookState.pressed)));
    await gesture.up();
  });
}
