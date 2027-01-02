// An application around a Popover, for the tests of the Popover and of what its panel shares with others.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/panel.dart';

const light = PmColors.light;
const ms40 = Duration(milliseconds: 40);
const ms60 = Duration(milliseconds: 60);

/// Holds whether a Popover is open, as an application does.
class Setting extends StatefulWidget {
  const Setting({
    super.key,
    this.open = false,
    this.takes = true,
    this.name = 'Settings',
    this.content = const Controls(),
    this.side = PmPopoverSide.bottom,
    this.align = PmPopoverAlign.start,
    this.hasTrigger = true,
    this.focusNode,
    this.isDisabled = false,
  });

  final bool open;

  /// Whether the application takes what the Popover says.
  final bool takes;

  final String name;
  final Widget content;
  final PmPopoverSide side;
  final PmPopoverAlign align;
  final bool hasTrigger;
  final FocusNode? focusNode;

  /// Whether the trigger is.
  final bool isDisabled;

  @override
  State<Setting> createState() => SettingState();
}

class SettingState extends State<Setting> {
  late bool open = widget.open;

  /// Every value that the Popover has told.
  final told = <bool>[];

  void set({required bool open}) => setState(() => this.open = open);

  @override
  Widget build(BuildContext context) => PmPopover(
    open: open,
    onOpenChange: (value) {
      told.add(value);
      if (widget.takes) setState(() => open = value);
    },
    trigger: widget.hasTrigger
        ? PmButton(
            label: widget.name,
            focusNode: widget.focusNode,
            disabled: widget.isDisabled,
          )
        : const SizedBox(width: 10, height: 10),
    label: '${widget.name} panel',
    content: widget.content,
    side: widget.side,
    align: widget.align,
  );
}

/// What stands in a Popover when a test says nothing else.
class Controls extends StatelessWidget {
  const Controls({super.key});

  @override
  Widget build(BuildContext context) => const Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      PmButton(label: 'Reset'),
      PmButton(label: 'Apply'),
    ],
  );
}

/// What a page has beside the Popover, which tells its press.
class Beside extends StatelessWidget {
  const Beside(this.label, this.told, {super.key, this.size = PmButtonSize.md});

  final String label;
  final List<String> told;
  final PmButtonSize size;

  @override
  Widget build(BuildContext context) =>
      PmButton(label: label, size: size, onPress: () => told.add(label));
}

/// A box that asks the Popover for a size of its own.
Widget box(double width, double height) =>
    SizedBox(width: width, height: height);

/// An application with a Navigator, whose page holds [child].
Widget page(
  Widget child, {
  bool reduced = false,
  PmMode mode = PmMode.light,
  PmPrimary? primary,
  TextDirection direction = TextDirection.ltr,
  GlobalKey<NavigatorState>? navigator,
}) => PmTheme(
  mode: mode,
  primary: primary,
  motion: reduced ? PmMotionSetting.reduced : PmMotionSetting.system,
  child: WidgetsApp(
    navigatorKey: navigator,
    color: light.background,
    builder: (_, child) =>
        Directionality(textDirection: direction, child: child!),
    pageRouteBuilder: <T>(settings, builder) => PageRouteBuilder<T>(
      settings: settings,
      transitionDuration: Duration.zero,
      reverseTransitionDuration: Duration.zero,
      pageBuilder: (context, _, _) => builder(context),
    ),
    home: child,
  ),
);

/// [child] with its upper left corner at a point of the window.
Widget at(double left, double top, Widget child) => Stack(
  children: [Positioned(left: left, top: top, child: child)],
);

Finder button(String label) =>
    find.byWidgetPredicate((one) => one is PmButton && one.label == label);

Future<void> pressEscape(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.escape);
  await tester.pump();
}

/// Opens the Popover of the page, which then moves and takes the focus. One that is open from the start does
/// neither.
Future<void> letOpen(WidgetTester tester, [String name = 'Settings']) async {
  tester
      .state<SettingState>(
        find.byWidgetPredicate((one) => one is Setting && one.name == name),
      )
      .set(open: true);
  await tester.pumpAndSettle();
}

/// What has the focus at this very moment: the label of the control, or that of the panel which has it
/// itself, or null for nothing. A screen reader hears of it one frame later.
String? focusedNow() {
  final at = FocusManager.instance.primaryFocus!.context!;
  return at.findAncestorWidgetOfExactType<PmButton>()?.label ??
      at.findAncestorWidgetOfExactType<PmInput>()?.label ??
      (at.findAncestorWidgetOfExactType<PanelBody>() == null
          ? null
          : at.findAncestorWidgetOfExactType<PmPopover>()!.label);
}
