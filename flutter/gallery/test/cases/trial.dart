// A contract and a component of the tests alone. A test builds its component from the pieces below,
// so that each can have one fault.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart' show PmCubic;
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/theme/looping.dart';
import 'package:pickman_gallery/mounts.g.dart';

import 'contract.dart';
import 'runner.dart';

final trial = CaseContract({
  'name': 'Trial',
  'platforms': {'flutter': true},
  'options': {
    'checked': {
      'type': 'boolean',
      'default': false,
      'event': 'onCheckedChange',
    },
    'text': {'type': 'string', 'default': '', 'event': 'onTextChange'},
    'label': {'type': 'string'},
  },
  'events': {'onPress': 'A press.', 'onKey': 'A key.'},
  'parts': {
    'control': <String, Object?>{},
    'panel': <String, Object?>{},
    'row': <String, Object?>{},
    'scrim': <String, Object?>{},
    'card': <String, Object?>{},
  },
  'access': {
    'role': 'button',
    'parts': {
      'row': {'role': 'button'},
    },
  },
  'cases': <Object?>[],
});

/// Runs one case on a component of these pieces, and gives back its faults.
Future<List<String>> run(
  WidgetTester tester,
  Mount mount, {
  Json expect = const {'moving': false},
  List<Json> steps = const [],
  Json options = const {},
  Json more = const {},
  Map<String, Mount> fixtures = const {},
}) => runCase(
  tester,
  contract: trial,
  component: MountedComponent(
    mount: mount,
    example: (_) => const SizedBox.shrink(),
    fixtures: fixtures,
  ),
  one: {
    'it': 'is a trial',
    'with': options,
    'do': steps,
    'expect': expect,
    ...more,
  },
);

/// A box of one size, as a part.
Widget box(
  String part, {
  double width = 100,
  double height = 48,
  Widget? child,
}) => Part(
  part,
  child: SizedBox(width: width, height: height, child: child),
);

/// Boxes from the top to the bottom.
Widget stack(List<Widget> children) =>
    Column(mainAxisSize: MainAxisSize.min, children: children);

/// A part that takes the pointer and the keyboard. While the focus came by a key, it shows the part
/// `line`.
class Control extends StatefulWidget {
  const Control({
    super.key,
    this.part = 'control',
    this.onPress,
    this.onDown,
    this.onUp,
    this.onHover,
    this.onKey,
    this.focusable = true,
  });

  final String part;
  final VoidCallback? onPress;
  final VoidCallback? onDown;
  final VoidCallback? onUp;
  final ValueChanged<bool>? onHover;
  final ValueChanged<KeyEvent>? onKey;
  final bool focusable;

  @override
  State<Control> createState() => _ControlState();
}

class _ControlState extends State<Control> {
  var _line = false;

  @override
  Widget build(BuildContext context) => Part(
    widget.part,
    child: Focus(
      canRequestFocus: false,
      onKeyEvent: (_, event) {
        if (event is! KeyUpEvent) widget.onKey?.call(event);
        return KeyEventResult.ignored;
      },
      child: FocusableActionDetector(
        enabled: widget.focusable,
        onShowFocusHighlight: (on) => setState(() => _line = on),
        actions: {
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) => widget.onPress?.call(),
          ),
        },
        child: MouseRegion(
          onEnter: (_) => widget.onHover?.call(true),
          onExit: (_) => widget.onHover?.call(false),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: widget.onPress,
            onTapDown: (_) => widget.onDown?.call(),
            onTapUp: (_) => widget.onUp?.call(),
            child: SizedBox(
              width: 100,
              height: 48,
              child: _line
                  ? const Part('line', child: SizedBox.expand())
                  : null,
            ),
          ),
        ),
      ),
    ),
  );
}

/// One line of text that fires each change.
class Writing extends StatefulWidget {
  const Writing({super.key, required this.emit, this.start = '', this.select});

  final Emit emit;
  final String start;

  /// What is selected once it has the focus.
  final TextSelection? select;

  @override
  State<Writing> createState() => _WritingState();
}

class _WritingState extends State<Writing> {
  late final _text = TextEditingController(text: widget.start);
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (widget.select case final selection? when _focus.hasFocus) {
        _text.selection = selection;
      }
    });
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Part(
    'control',
    child: SizedBox(
      width: 200,
      child: EditableText(
        controller: _text,
        focusNode: _focus,
        style: const TextStyle(fontSize: 14),
        cursorColor: const Color(0xFF000000),
        backgroundCursorColor: const Color(0xFF000000),
        onChanged: (text) => widget.emit('onTextChange', text),
        onSubmitted: (_) => widget.emit('onPress'),
      ),
    ),
  );
}

/// Runs [start] when it is there, and what that gives back when it goes.
class Living extends StatefulWidget {
  const Living(this.start, {super.key, this.child = const SizedBox.shrink()});

  final VoidCallback Function(TickerProvider vsync) start;
  final Widget child;

  @override
  State<Living> createState() => _LivingState();
}

class _LivingState extends State<Living> with TickerProviderStateMixin {
  late final VoidCallback _end;

  @override
  void initState() {
    super.initState();
    _end = widget.start(this);
  }

  @override
  void dispose() {
    _end();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Shows [child] in the overlay of the page, as a route or a toaster does. Nothing of it stands in the
/// component then.
class Above extends StatefulWidget {
  const Above(this.child, {super.key});

  final Widget child;

  @override
  State<Above> createState() => _AboveState();
}

class _AboveState extends State<Above> {
  late final _entry = OverlayEntry(builder: (_) => Center(child: widget.child));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => Overlay.of(context).insert(_entry),
    );
  }

  @override
  void dispose() {
    _entry.remove();
    _entry.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

/// Takes the focus as soon as it is there, and is no part.
class Taking extends StatefulWidget {
  const Taking({super.key});

  @override
  State<Taking> createState() => _TakingState();
}

class _TakingState extends State<Taking> {
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _focus.requestFocus());
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      Focus(focusNode: _focus, child: const SizedBox(width: 40, height: 40));
}

/// A loop of the kit.
Widget looping({Widget child = const SizedBox.shrink()}) => Living((vsync) {
  final loop = LoopingValue(
    vsync,
    const [0, 1],
    const Duration(seconds: 1),
    const PmCubic(0, 0, 1, 1),
  );
  return loop.dispose;
}, child: child);
