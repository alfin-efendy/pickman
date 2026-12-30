/// The frame of a text field, and of everything that looks like one.
library;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../theme/moving.dart';
import '../theme/theme.dart';
import 'field_scope.dart';
import 'input_group_scope.dart';
import 'look.dart';
import 'surface.dart';

/// What a [TextFrame] is drawn with. Its caller takes all of it from its look file, where the methods that
/// ask for the states can be handed over as they are.
class TextFrameLook {
  const TextFrameLook({
    this.height = 0,
    required this.padding,
    required this.ownWidth,
    required this.radius,
    this.fill,
    required this.line,
    required this.lineWidth,
    required this.lineMotion,
    required this.ring,
    required this.ringWidth,
    required this.ringGap,
    required this.ringMotion,
    required this.opacity,
    required this.xMotion,
  });

  /// The least height. What stands in the frame may need more.
  final double height;

  final EdgeInsetsGeometry padding;

  /// Its width where the parent sets no limit.
  final double ownWidth;

  final double radius;
  final Color? fill;

  final Color Function({required Set<LookState> states}) line;
  final double Function({required Set<LookState> states}) lineWidth;
  final LookMotion lineMotion;

  final Color? Function({required Set<LookState> states}) ring;
  final double ringWidth;
  final double ringGap;
  final LookMotion ringMotion;

  final double Function({required Set<LookState> states}) opacity;

  /// How it moves sideways when an error appears.
  final LookMotion xMotion;
}

/// Draws the frame around [child], as wide as the parent allows: its line, and the ring outside it. It moves
/// sideways once when an error appears, and dims all that stands in it while that is disabled, unless a
/// Field dims it already.
///
/// The [states] come from the caller: focus, error and disabled. Hover it finds out by itself. In an Input
/// Group they come from the [input], and the frame has them in the same frame in which the Input is built.
class TextFrame extends StatefulWidget {
  const TextFrame({
    super.key,
    required this.look,
    this.states = const {},
    this.input,
    required this.child,
  });

  final TextFrameLook look;
  final Set<LookState> states;

  /// The Input of the group that draws this frame. It then says the states in place of [states].
  final GroupedInput? input;

  final Widget child;

  @override
  State<TextFrame> createState() => _TextFrameState();
}

/// What the Input of a group says comes while that Input is built, too late to build this widget again. So
/// everything that a state changes is a value that only the painting listens to.
class _TextFrameState extends State<TextFrame> with TickerProviderStateMixin {
  static const _nothing = Color(0x00000000);

  late final _line = MovingColor(this);
  late final _ring = MovingColor(this);
  final _lineWidth = ValueNotifier<double>(0);
  final _opacity = ProxyAnimation(kAlwaysCompleteAnimation);

  /// How much of the way sideways is done. At its end it stands where it belongs.
  late final _way = MovingValue(this, 1, MovingKind.place)..addListener(_move);
  final _moved = GlobalKey();

  var _isHovered = false;

  /// Null until it is known: an error that is there from the start moves nothing.
  bool? _hadError;

  late PmThemeData _theme;
  late bool _isDimmedByField;

  @override
  void initState() {
    super.initState();
    widget.input?.states.addListener(_take);
  }

  @override
  void didUpdateWidget(TextFrame before) {
    super.didUpdateWidget(before);
    if (before.input == widget.input) return;
    before.input?.states.removeListener(_take);
    widget.input?.states.addListener(_take);
  }

  /// When all of the group leaves the page, its Input says so after this widget has lost its place there.
  @override
  void deactivate() {
    widget.input?.states.removeListener(_take);
    super.deactivate();
  }

  @override
  void activate() {
    super.activate();
    widget.input?.states.addListener(_take);
  }

  @override
  void dispose() {
    _line.dispose();
    _ring.dispose();
    _lineWidth.dispose();
    _way.dispose();
    super.dispose();
  }

  void _hover({required bool isOver}) {
    _isHovered = isOver;
    _take();
  }

  /// Takes over the states that hold now.
  void _take() {
    final input = widget.input;
    final said = input == null ? widget.states : input.states.value;
    if (said == null) {
      // The Input has gone, or is not built yet. A movement was for its error alone.
      _hadError = null;
      _way.jump(1);
      return;
    }
    final isDisabled = said.contains(LookState.disabled);
    final states = {...said, if (_isHovered && !isDisabled) LookState.hover};
    final TextFrame(:look) = widget;
    final colors = _theme.colors;
    _line.to(
      look.line(states: states),
      look.lineMotion.transition!,
      colors: colors,
    );
    _ring.to(
      look.ring(states: states) ?? _nothing,
      look.ringMotion.transition!,
      colors: colors,
    );
    _lineWidth.value = look.lineWidth(states: states);
    _opacity.parent = AlwaysStoppedAnimation(
      look.opacity(
        states: _isDimmedByField
            ? states.difference({LookState.disabled})
            : states,
      ),
    );

    _way.reduced = _theme.reduced;
    final hasError = said.contains(LookState.error);
    if (hasError && _hadError == false) {
      _way
        ..jump(0)
        ..to(1, look.xMotion.transition!);
    }
    _hadError = hasError;
  }

  Matrix4 get _shift =>
      Matrix4.translationValues(widget.look.xMotion.valueAt(_way.value), 0, 0);

  void _move() {
    final object = _moved.currentContext?.findRenderObject();
    (object as RenderTransform?)?.transform = _shift;
  }

  @override
  Widget build(BuildContext context) {
    final TextFrame(:look, :input, :child) = widget;
    _theme = PmTheme.of(context);
    _isDimmedByField = FieldScope.of(context).disabled;
    _take();
    final frame = MouseRegion(
      onEnter: (_) => _hover(isOver: true),
      onExit: (_) => _hover(isOver: false),
      child: LimitedBox(
        maxWidth: look.ownWidth,
        child: Transform(
          key: _moved,
          transform: _shift,
          child: FadeTransition(
            opacity: _opacity,
            child: CustomPaint(
              painter: _FramePainter(look, _line, _ring, _lineWidth),
              child: Container(
                width: double.infinity,
                constraints: BoxConstraints(minHeight: look.height),
                padding: look.padding,
                child: child,
              ),
            ),
          ),
        ),
      ),
    );
    // A press on what stands beside the Input in a group is none outside of the Input.
    return input == null ? frame : TextFieldTapRegion(child: frame);
  }
}

class _FramePainter extends CustomPainter {
  _FramePainter(this.look, this.line, this.ring, this.lineWidth)
    : super(repaint: Listenable.merge([line, ring, lineWidth]));

  final TextFrameLook look;
  final MovingColor line;
  final MovingColor ring;
  final ValueNotifier<double> lineWidth;

  @override
  void paint(Canvas canvas, Size size) => paintGround(
    canvas,
    size,
    radius: look.radius,
    fill: look.fill ?? const Color(0x00000000),
    line: line.value,
    lineWidth: lineWidth.value,
    ring: ring.value,
    ringWidth: look.ringWidth,
    ringGap: look.ringGap,
  );

  // The two colours and the width ask for a new picture by themselves.
  @override
  bool shouldRepaint(_FramePainter before) =>
      look.radius != before.look.radius ||
      look.fill != before.look.fill ||
      look.ringWidth != before.look.ringWidth ||
      look.ringGap != before.look.ringGap;
}
