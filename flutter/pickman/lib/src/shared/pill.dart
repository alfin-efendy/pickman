/// What stands behind the chosen entry of a row and glides to the next one.
library;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../behavior/spring.dart';
import '../theme/moving.dart';
import '../theme/theme.dart';
import 'entry_follower.dart';
import 'entry_places.dart';

/// The pill behind the chosen entry of a row. It glides from one entry to the next on [spring] and
/// takes the width of each. It draws [child] on itself and only there: a second copy of the whole row
/// in the colour of a chosen entry, so that a text changes its colour exactly at the edge of the pill.
///
/// Put it over the row in a [Stack] with [Positioned.fill], so that both copies lie on each other. No
/// press and no screen reader meets it. As a part it is as large as the row in which it glides.
class Pill extends StatefulWidget {
  /// One pill for a whole row, behind the entry [at] of [places]. Where nothing was chosen before, it
  /// fades in at its entry on [fade].
  const Pill({
    super.key,
    required EntryPlaces this.places,
    required this.at,
    required this.radius,
    required this.fill,
    this.line,
    this.lineWidth = 0,
    this.thickness,
    this.opacity = 1,
    this.ground,
    required PmTransition this.spring,
    this.fade,
    this.child,
  });

  /// The pill of one entry alone, which fills it, and fades in and out as the entry [isThere].
  const Pill.own({
    super.key,
    required bool isThere,
    required this.radius,
    required this.fill,
    this.line,
    this.lineWidth = 0,
    this.opacity = 1,
    this.ground,
    required PmTransition this.fade,
    this.child,
  }) : places = null,
       at = isThere ? 0 : null,
       thickness = null,
       spring = null;

  final EntryPlaces? places;

  /// The index of the chosen entry, or null when nothing is chosen.
  final int? at;

  final double radius;
  final Color fill;
  final Color? line;
  final double lineWidth;

  /// Null when it is as high as its entry. Else it is a line of this height at the lower edge.
  final double? thickness;

  /// That of the chosen entry, which is dimmed while it is disabled, and the pill with it.
  final double opacity;

  /// What the row stands on. It hides the row below a dimmed pill, whose text would else shine through.
  final Color? ground;

  final PmTransition? spring;

  /// Without one, the pill is there and gone at once.
  final PmTransition? fade;

  final Widget? child;

  @override
  State<Pill> createState() => _PillState();
}

class _PillState extends State<Pill> with TickerProviderStateMixin {
  late final _x = MovingValue(this, 0, MovingKind.place);
  late final _width = MovingValue(this, 0, MovingKind.place);
  late final _share = MovingValue(
    this,
    widget.at == null ? 0 : 1,
    MovingKind.look,
  );

  @override
  void dispose() {
    _x.dispose();
    _width.dispose();
    _share.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = PmTheme.of(context).reduced;
    _x.reduced = reduced;
    _width.reduced = reduced;
    final share = widget.at == null ? 0.0 : 1.0;
    switch (widget.fade) {
      case final fade?:
        _share.to(share, fade);
      case null:
        _share.jump(share);
    }
    return IgnorePointer(
      child: ExcludeSemantics(
        child: _PillBox(look: widget, x: _x, width: _width, share: _share),
      ),
    );
  }
}

class _PillBox extends SingleChildRenderObjectWidget {
  _PillBox({
    required this.look,
    required this.x,
    required this.width,
    required this.share,
  }) : super(child: look.child);

  final Pill look;
  final MovingValue x;
  final MovingValue width;
  final MovingValue share;

  @override
  _RenderPill createRenderObject(BuildContext context) =>
      _RenderPill(look, x, width, share);

  @override
  void updateRenderObject(BuildContext context, _RenderPill renderObject) =>
      renderObject
        ..places = look.places
        ..at = look.at
        ..look = look;
}

class _RenderPill extends RenderEntryFollower {
  _RenderPill(this._look, this._x, this._width, this._share)
    : super([_x, _width, _share], places: _look.places, at: _look.at);

  final MovingValue _x;
  final MovingValue _width;
  final MovingValue _share;

  Pill _look;
  set look(Pill value) {
    _look = value;
    markNeedsPaint();
  }

  final _fading = LayerHandle<OpacityLayer>();
  final _dimmed = LayerHandle<OpacityLayer>();
  final _cut = LayerHandle<ClipRRectLayer>();

  @override
  void dispose() {
    _fading.layer = null;
    _dimmed.layer = null;
    _cut.layer = null;
    super.dispose();
  }

  /// It may fade at any time.
  @override
  bool get alwaysNeedsCompositing => true;

  @override
  bool get isGoing => _x.isMoving;

  @override
  void go(Rect place, {required bool glides}) {
    if (glides) {
      _x.to(place.left, _look.spring!);
      _width.to(place.width, _look.spring!);
    } else {
      _x.jump(place.left);
      _width.jump(place.width);
    }
  }

  /// Where it stands now, or null when it does not show.
  RRect? get _shape {
    final place = this.place;
    if (place == null || _share.value <= 0 || _width.value <= 0) return null;
    final height = _look.thickness ?? place.height;
    return RRect.fromRectAndRadius(
      Rect.fromLTWH(_x.value, place.bottom - height, _width.value, height),
      Radius.circular(_look.radius),
    );
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    follow();
    final shape = _shape;
    if (shape == null) return;
    _faded(context, offset, _share.value, _fading, (context, offset) {
      if ((_look.opacity, _look.ground) case (< 1, final ground?)) {
        context.canvas.drawRRect(shape.shift(offset), Paint()..color = ground);
      }
      _faded(context, offset, _look.opacity, _dimmed, (context, offset) {
        final edge = shape.shift(offset);
        context.canvas.drawRRect(edge, Paint()..color = _look.fill);
        if (_look.line case final line? when _look.lineWidth > 0) {
          context.canvas.drawRRect(
            edge.deflate(_look.lineWidth / 2),
            Paint()
              ..color = line
              ..style = PaintingStyle.stroke
              ..strokeWidth = _look.lineWidth,
          );
        }
        if (child == null) return;
        _cut.layer = context.pushClipRRect(
          needsCompositing,
          offset,
          shape.outerRect,
          shape,
          super.paint,
          oldLayer: _cut.layer,
        );
      });
    });
  }

  void _faded(
    PaintingContext context,
    Offset offset,
    double opacity,
    LayerHandle<OpacityLayer> handle,
    PaintingContextCallback painter,
  ) {
    if (opacity >= 1) {
      handle.layer = null;
      painter(context, offset);
    } else {
      handle.layer = context.pushOpacity(
        offset,
        (opacity * 255).round().clamp(0, 255),
        painter,
        oldLayer: handle.layer,
      );
    }
  }

  @override
  Rect? describeApproximatePaintClip(RenderObject child) =>
      _shape?.outerRect ?? Rect.zero;
}
