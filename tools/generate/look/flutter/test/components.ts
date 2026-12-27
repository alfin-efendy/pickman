// Components in Dart as a person would write them for three contracts, with the types an application
// uses, and tests for the functions that mount them.

import type { Contract } from "../../../../contracts/types"
import { small } from "./trial"

const WIDGET = `
  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
`

/** The component of the contract with every form, with its second form or without. */
export function toggleGroup({ multiple = true } = {}): string {
  const shared = `
    super.key,
    this.label,
    required this.trigger,
    required this.items,
    this.pressed = ToggleGroupDefaults.pressed,
    this.onPressedChange,
    this.variant = ToggleGroupDefaults.variant,
    this.icon,
    this.rows = ToggleGroupDefaults.rows,
    this.undo,
    this.control,
    this.loading = ToggleGroupDefaults.loading,
    this.disabled = ToggleGroupDefaults.disabled,
    this.onSubmit,
  `
  const second = `
    const PmToggleGroup.multiple({
      ${shared}
      required List<String> value,
      void Function(List<String> value)? onValueChange,
    }) : one = null, onOne = null, several = value, onSeveral = onValueChange;
  `
  return `
    import 'package:flutter/widgets.dart';
    import 'look.g.dart';

    class PmToggleGroup extends StatelessWidget {
      const PmToggleGroup({
        ${shared}
        String? value,
        void Function(String value)? onValueChange,
      }) : one = value, onOne = onValueChange, several = null, onSeveral = null;
      ${multiple ? second : ""}

      final String? label;
      final Widget trigger;
      final List<PmToggleGroupEntry> items;
      final String? one;
      final void Function(String value)? onOne;
      final List<String>? several;
      final void Function(List<String> value)? onSeveral;
      final bool pressed;
      final void Function(bool value)? onPressedChange;
      final PmToggleGroupVariant variant;
      final Widget? icon;
      final num rows;
      final PmToggleGroupUndo? undo;
      final FocusNode? control;
      final bool loading;
      final bool disabled;
      final void Function()? onSubmit;
      ${WIDGET}
    }
  `
}

/** The place of a list with one kind, whose entries carry a content, and a content of several. */
export const tabsContract: Contract = small("Tabs", {
  options: {
    label: { type: "string", required: true },
    items: {
      type: "list",
      required: true,
      entries: {
        item: {
          value: { type: "string", required: true },
          icon: { type: "icon" },
          content: { type: "content", required: true },
          onPress: { type: "event" },
        },
      },
    },
    value: { type: "entry", event: "onValueChange", about: "Missing: the first item." },
    actions: { type: "content" },
    stretch: { type: "boolean", default: false },
  },
  parts: { list: {}, tab: {}, mark: {}, panel: {} },
  motion: [
    {
      what: "mark.scale",
      when: "it opens",
      if: { stretch: false },
      from: 0.5,
      to: 1,
      duration: 100,
      curve: "linear",
    },
    {
      what: "mark.scale",
      when: "it opens",
      if: { stretch: true },
      from: 0.7,
      to: 1,
      duration: 100,
      curve: "linear",
    },
    { what: "panel.y", when: "it opens", unit: "share", from: 1, to: 0, duration: 200, curve: "linear" },
    { what: "panel.y", when: "it closes", unit: "share", from: 0, to: 1, duration: 160, curve: "linear" },
    { what: "panel.opacity", when: "it closes", follows: "panel.y", values: [1, 1, 0], at: [0, 0.12, 1] },
  ],
  access: { role: "tablist", name: "label", parts: { tab: { role: "tab", name: "value" } } },
})

export const tabs = `
  import 'package:flutter/widgets.dart';
  import 'look.g.dart';

  class PmTabs extends StatelessWidget {
    const PmTabs({
      super.key,
      required this.label,
      required this.items,
      this.value,
      this.onValueChange,
      this.actions,
      this.stretch = TabsDefaults.stretch,
    });
    final String label;
    final List<PmTabsItem> items;
    final String? value;
    final void Function(String value)? onValueChange;
    final List<Widget>? actions;
    final bool stretch;
    ${WIDGET}
  }
`

/** Toast is called, not placed. */
export const toastContract: Contract = small("Toast", {
  options: {
    title: { type: "string", required: true },
    variant: { type: "enum", values: ["neutral", "loading"], default: "neutral" },
    action: {
      type: "group",
      fields: { label: { type: "string", required: true }, onPress: { type: "event" } },
    },
    duration: { type: "number", default: 4000 },
  },
  parts: { toast: {}, action: {} },
  access: { role: "status", name: "title" },
})

export const toast = `
  import 'package:flutter/widgets.dart';
  import 'look.g.dart';

  class PmToastHandle {
    const PmToastHandle(this.said);
    final List<String> said;
    void update({
      required String title,
      PmToastVariant variant = ToastDefaults.variant,
      PmToastAction? action,
      num duration = ToastDefaults.duration,
    }) => said.add('update $title \${variant.name} \${action?.label} $duration');
    void dismiss() => said.add('dismiss');
  }

  class PmToaster extends InheritedWidget {
    const PmToaster({super.key, required this.said, required super.child});
    final List<String> said;
    static PmToaster of(BuildContext context) => context.getInheritedWidgetOfExactType<PmToaster>()!;
    PmToastHandle toast({
      required String title,
      PmToastVariant variant = ToastDefaults.variant,
      PmToastAction? action,
      num duration = ToastDefaults.duration,
    }) {
      said.add('toast $title \${variant.name} \${action?.label} $duration');
      action?.onPress?.call();
      return PmToastHandle(said);
    }
    @override
    bool updateShouldNotify(PmToaster old) => false;
  }
`

/** The options of the first case of the contract arrive, and every event comes out under its name. */
export const mountTests = (contract: Contract): string => `
  import 'dart:convert';

  import 'package:flutter/widgets.dart';
  import 'package:flutter_test/flutter_test.dart';
  import 'package:pickman/pickman.dart';
  import 'package:pickman_gallery/mounts.g.dart';

  final options = jsonDecode(r'''${JSON.stringify(contract.cases[0]!.with)}''') as Map<String, Object?>;
  const trigger = SizedBox.shrink();

  void main() {
    final events = <List<Object?>>[];
    void emit(String event, [Object? value]) => events.add([event, value]);
    setUp(events.clear);

    PmToggleGroup mount(Map<String, Object?> more, {FocusNode? control}) =>
        mountToggleGroup({...options, ...more}, emit, trigger: trigger, control: control) as PmToggleGroup;

    test('every option of a case arrives', () {
      final control = FocusNode();
      final it = mount({'icon': 'eye', 'value': 'wide', 'disabled': true, 'pressed': true}, control: control);
      expect([it.label, it.rows, it.variant], ['File', 4, PmToggleGroupVariant.ghost]);
      expect([it.trigger, it.control, it.one], [trigger, control, 'wide']);
      expect([it.pressed, it.disabled, it.loading], [true, true, false]);
      expect((it.icon! as PmIcon).icon, PmIcons.eye);
      expect(it.undo!.label, 'Undo');

      final [action, radio, submenu, separator] = it.items;
      expect((action as PmToggleGroupAction).label, 'Copy path');
      expect((action.icon! as PmIcon).icon, PmIcons.copy);
      expect(action.destructive, isFalse);
      expect((radio as PmToggleGroupRadio).value, 'compact');
      expect([for (final one in radio.options!) one.value], ['compact', 'wide']);
      expect([for (final one in radio.options!) one.disabled], [false, true]);
      final inside = (submenu as PmToggleGroupSubmenu).items!.single as PmToggleGroupAction;
      expect(inside.label, 'Copy link');
      expect(separator, isA<PmToggleGroupSeparator>());
    });

    test('an option that a case leaves out or sets to null has its default', () {
      final it = mount({'rows': null, 'variant': null, 'undo': null, 'label': null});
      expect([it.rows, it.variant, it.undo, it.label], [3, PmToggleGroupVariant.primary, null, null]);
      expect([it.one, it.icon, it.control, it.several], [null, null, null, null]);
    });

    test('while multiple is on, the second form takes the list', () {
      final it = mount({'multiple': true, 'value': ['compact', 'wide']});
      expect([it.one, it.several], [null, ['compact', 'wide']]);
      expect(mount({'multiple': true}).several, isEmpty);
      it.onSeveral!(['wide']);
      expect(events, [['onValueChange', ['wide']]]);
    });

    test('each event comes out with its value, and one of an entry with its part', () {
      final it = mount({});
      it.onSubmit!();
      it.onPressedChange!(true);
      it.onOne!('wide');
      it.undo!.onPress!();
      (it.items[0] as PmToggleGroupAction).onPress!();
      (it.items[1] as PmToggleGroupRadio).onValueChange!('wide');
      ((it.items[2] as PmToggleGroupSubmenu).items!.single as PmToggleGroupAction).onPress!();
      expect(events, [
        ['onSubmit', null],
        ['onPressedChange', true],
        ['onValueChange', 'wide'],
        ['onPress', null],
        ['row/copy-path.onPress', null],
        ['row/wide.onValueChange', 'wide'],
        ['row/copy-link.onPress', null],
      ]);
    });

    test('a content inside an entry comes from the fixture, and several stand in a list', () {
      const panel = SizedBox(width: 1);
      final it = mountTabs(
        {'label': 'Settings', 'items': [{'value': 'model'}]},
        emit,
        actions: const [trigger, trigger],
        itemContent: (entry) => entry['value'] == 'model' ? panel : trigger,
      ) as PmTabs;
      expect([it.items.single.content, it.actions!.length, it.value], [panel, 2, null]);
      it.items.single.onPress!();
      expect(events, [['tab/model.onPress', null]]);
    });

    testWidgets('a toast is called once, and updated when it gets other options', (tester) async {
      final said = <String>[];
      final toast = {'title': 'Removed', 'action': {'label': 'Undo'}};
      Future<void> show(Map<String, Object?> options) =>
          tester.pumpWidget(PmToaster(said: said, child: mountToast(options, emit)));
      await show(toast);
      await show(toast);
      expect(said, ['toast Removed neutral Undo 4000']);
      expect(events, [['onPress', null]]);
      await show({'title': 'Wait', 'variant': 'loading', 'duration': 10});
      expect(said.last, 'update Wait loading null 10');
    });

    test('the list names what can be mounted alone, the fixtures and the first example', () {
      expect(mountedComponents.keys, ['tabs', 'toast', 'toggle-group']);
      expect(mountedComponents['toast']!.mount, mountToast);
      // Without its trigger and its contents, a component stands only in a fixture.
      expect([mountedComponents['tabs']!.mount, mountedComponents['toggle-group']!.mount], [null, null]);
      expect(mountedComponents['toggle-group']!.fixtures.keys, ['menu']);
      expect(mountedComponents['toast']!.fixtures, isEmpty);
    });
  }
`
