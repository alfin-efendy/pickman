import 'package:flutter/widgets.dart';

import '../shared/entry_follower.dart';
import '../shared/entry_places.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// The dot in the middle of the chosen ring. One dot serves the whole group and glides from ring to ring.
/// Where nothing was chosen before, it appears at its ring. As a part it is as large as the group.
class Dot extends StatefulWidget {
  const Dot({
    super.key,
    required this.places,
    required this.at,
    required this.size,
    required this.color,
    required this.opacity,
  });

  /// Of the rings.
  final EntryPlaces places;

  /// The index of the chosen item.
  final int? at;

  final double size;
  final Color color;

  /// That of the chosen item, which is dimmed while it is disabled.
  final double opacity;

  @override
  State<Dot> createState() => _DotState();
}

class _DotState extends State<Dot> with TickerProviderStateMixin {
  static final _appears = RadioGroupLook.dotScaleMotion;

  late final _x = MovingValue(this, 0, MovingKind.place);
  late final _y = MovingValue(this, 0, MovingKind.place);
  late final _scale = MovingValue(this, _appears.to!, MovingKind.place);

  @override
  void didUpdateWidget(Dot before) {
    super.didUpdateWidget(before);
    if (before.at != null || widget.at == null) return;
    _scale
      ..jump(_appears.from!)
      ..to(_appears.to!, _appears.transition!);
  }

  @override
  void dispose() {
    _x.dispose();
    _y.dispose();
    _scale.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = PmTheme.of(context).reduced;
    for (final value in [_x, _y, _scale]) {
      value.reduced = reduced;
    }
    return IgnorePointer(
      child: _DotBox(look: widget, x: _x, y: _y, scale: _scale),
    );
  }
}

class _DotBox extends LeafRenderObjectWidget {
  const _DotBox({
    required this.look,
    required this.x,
    required this.y,
    required this.scale,
  });

  final Dot look;
  final MovingValue x;
  final MovingValue y;
  final MovingValue scale;

  @override
  _RenderDot createRenderObject(BuildContext context) =>
      _RenderDot(look, x, y, scale);

  @override
  void updateRenderObject(BuildContext context, _RenderDot renderObject) =>
      renderObject
        ..places = look.places
        ..at = look.at
        ..look = look;
}

class _RenderDot extends RenderEntryFollower {
  _RenderDot(this._look, this._x, this._y, this._scale)
    : super([_x, _y, _scale], places: _look.places, at: _look.at);

  final MovingValue _x;
  final MovingValue _y;
  final MovingValue _scale;

  Dot _look;
  set look(Dot value) {
    _look = value;
    markNeedsPaint();
  }

  @override
  bool get isGoing => _x.isMoving || _y.isMoving;

  @override
  void go(Rect place, {required bool glides}) {
    final Offset(:dx, :dy) = place.center;
    if (glides) {
      _x.to(dx, RadioGroupLook.dotXMotion.transition!);
      _y.to(dy, RadioGroupLook.dotYMotion.transition!);
    } else {
      _x.jump(dx);
      _y.jump(dy);
    }
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    follow();
    if (_look.at == null || place == null) return;
    final color = _look.color;
    context.canvas.drawCircle(
      offset + Offset(_x.value, _y.value),
      _look.size / 2 * _scale.value,
      Paint()..color = color.withValues(alpha: color.a * _look.opacity),
    );
  }
}
