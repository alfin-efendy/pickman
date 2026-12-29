/// The pill behind the chosen entry of a row: it glides on a spring and draws the text inside it
/// in a second colour.
library;

import 'dart:ui';

import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'surface.dart';

/// The layout of one item in a pill row: its offset from the start and its width.
class PillItem {
  const PillItem({required this.offset, required this.width});

  final double offset;
  final double width;
}

/// A pill that sits behind the selected entry. It glides from one entry to the next on a spring,
/// and fades in when there was nothing selected before. When [item] is null the pill fades out.
///
/// Put it behind the row in a [Stack]. The [children] are drawn clipped to the pill shape, so that
/// text inside the pill gets a different colour than text outside it.
class Pill extends StatefulWidget {
  const Pill({
    super.key,
    required this.item,
    required this.height,
    required this.radius,
    required this.fill,
    required this.line,
    required this.lineWidth,
    required this.spring,
    required this.fadeDuration,
    required this.fadeCurve,
    this.children = const [],
  });

  /// Where the pill stands, or null when nothing is selected.
  final PillItem? item;

  final double height;
  final double radius;
  final Color fill;
  final Color line;
  final double lineWidth;

  /// The spring for position and width.
  final PmTransition spring;

  /// The duration for the fade-in of a new pill.
  final PmTransition fadeDuration;

  /// A cubic for the fade.
  final PmTransition fadeCurve;

  /// Widgets that are clipped to the pill shape, drawn on top of the fill.
  final List<Widget> children;

  @override
  State<Pill> createState() => _PillState();
}

class _PillState extends State<Pill> with TickerProviderStateMixin {
  late final _x = MovingValue(this, 0, MovingKind.place);
  late final _width = MovingValue(this, 0, MovingKind.place);
  late final _opacity = MovingValue(this, 0, MovingKind.look);

  /// Whether the pill has had an item before.
  var _hadItem = false;

  @override
  void dispose() {
    _x.dispose();
    _width.dispose();
    _opacity.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = PmTheme.of(context);
    _x.reduced = theme.reduced;
    _width.reduced = theme.reduced;
    _opacity.reduced = theme.reduced;

    final item = widget.item;
    if (item != null) {
      if (!_hadItem) {
        // First selection: jump to position, fade in.
        _x.jump(item.offset);
        _width.jump(item.width);
        _opacity.to(1, widget.fadeDuration);
        _hadItem = true;
      } else {
        // Glide to new position.
        _x.to(item.offset, widget.spring);
        _width.to(item.width, widget.spring);
        if (_opacity.value < 1) _opacity.to(1, widget.fadeDuration);
      }
    } else {
      if (_hadItem) {
        _opacity.to(0, widget.fadeDuration);
      }
    }

    return AnimatedBuilder(
      animation: Listenable.merge([_x, _width, _opacity]),
      builder: (context, _) {
        final opacity = clampDouble(_opacity.value, 0, 1);
        if (opacity == 0) return const SizedBox.shrink();
        final x = _x.value;
        final w = _width.value;
        return Opacity(
          opacity: opacity,
          child: Positioned(
            left: x,
            width: w,
            height: widget.height,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned.fill(
                  child: Surface(
                    radius: widget.radius,
                    fill: widget.fill,
                    line: widget.line,
                    lineWidth: widget.lineWidth,
                  ),
                ),
                // The clipped content on top (e.g. text in the pill colour).
                for (final child in widget.children)
                  Positioned(
                    left: -x,
                    width:
                        0, // Will be overridden by the child's own constraints.
                    height: widget.height,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(widget.radius),
                      child: SizedBox(
                        width: w,
                        height: widget.height,
                        child: OverflowBox(
                          alignment: AlignmentDirectional.centerStart,
                          minWidth: 0,
                          maxWidth: double.infinity,
                          minHeight: widget.height,
                          maxHeight: widget.height,
                          child: Transform.translate(
                            offset: Offset(-x, 0),
                            child: child,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}
