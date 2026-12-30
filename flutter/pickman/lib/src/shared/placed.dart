/// A panel beside its trigger, which grows out of it.
library;

import 'dart:math' as math;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../behavior/placement.dart';
import 'panel.dart';

/// What moves of a panel that stands beside its trigger. A panel that leaves one out has it at rest.
enum PlacedMove {
  opacity,
  scale,

  /// How far it is from its place, away from the trigger on the side where it really stands.
  travel,
}

/// Puts [child] beside the trigger of [scene], where `placePanel` says, and gives it no more room than
/// there is. It follows the trigger in the same frame, without a movement, and so it does when its content
/// changes its size.
///
/// While it enters and leaves, it grows from the edge that faces the trigger: from its corner for
/// [PanelAlign.start] and [PanelAlign.end], and from its middle for [PanelAlign.center].
class Placed extends StatelessWidget {
  const Placed({
    super.key,
    required this.scene,
    required this.side,
    required this.align,
    required this.gap,
    required this.edge,
    this.maxWidth = double.infinity,
    required this.child,
  });

  final PanelScene scene;
  final PanelSide side;
  final PanelAlign align;

  /// Between the panel and its trigger.
  final double gap;

  /// Between the panel and the edges of the window.
  final double edge;

  final double maxWidth;
  final Widget child;

  @override
  Widget build(BuildContext context) => _Placed(
    look: this,
    direction: Directionality.of(context),
    child: ListenableBuilder(
      listenable: scene.presence,
      builder: (context, child) => Opacity(
        opacity: scene.presence.valueOf(PlacedMove.opacity) ?? 1,
        child: child,
      ),
      // Nothing in it is drawn again while it moves.
      child: RepaintBoundary(child: child),
    ),
  );
}

class _Placed extends SingleChildRenderObjectWidget {
  const _Placed({
    required this.look,
    required this.direction,
    required super.child,
  });

  final Placed look;
  final TextDirection direction;

  @override
  RenderPlaced createRenderObject(BuildContext context) =>
      RenderPlaced(look, direction);

  @override
  void updateRenderObject(BuildContext context, RenderPlaced renderObject) =>
      renderObject.update(look, direction);
}

/// Fills the window, and draws its child in its place there.
class RenderPlaced extends RenderShiftedBox {
  RenderPlaced(this._look, this._direction) : super(null);

  Placed _look;
  TextDirection _direction;

  late PanelPlace _place;

  void update(Placed look, TextDirection direction) {
    if (attached && look.scene.presence != _look.scene.presence) {
      _look.scene.presence.removeListener(_moved);
      look.scene.presence.addListener(_moved);
    }
    _look = look;
    _direction = direction;
    markNeedsLayout();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _look.scene.presence.addListener(_moved);
  }

  @override
  void detach() {
    _look.scene.presence.removeListener(_moved);
    super.detach();
  }

  void _moved() {
    markNeedsPaint();
    markNeedsSemanticsUpdate();
  }

  @override
  bool get sizedByParent => true;

  @override
  Size computeDryLayout(BoxConstraints constraints) => constraints.biggest;

  PanelPlace _placeOf(Size panel) => placePanel(
    _look.scene.trigger,
    panel,
    _look.scene.window,
    _look.side,
    _look.align,
    direction: _direction,
    gap: _look.gap,
    edge: _look.edge,
  );

  @override
  void performLayout() {
    final child = this.child!;
    // One that never fits goes where there is most room, so no place offers it more than this.
    final most = _placeOf(const Size(0, double.infinity)).maxHeight;
    final width = _look.scene.window.width - 2 * _look.edge;
    final room = BoxConstraints(
      maxWidth: math.max(0, math.min(_look.maxWidth, width)),
      maxHeight: most,
    );
    child.layout(room, parentUsesSize: true);
    _place = _placeOf(child.size);
    if (child.size.height > _place.maxHeight) {
      child.layout(
        room.copyWith(maxHeight: _place.maxHeight),
        parentUsesSize: true,
      );
      _place = _placeOf(child.size);
    }
    (child.parentData! as BoxParentData).offset = _place.position;
  }

  /// The point of the panel that does not move while it grows.
  Offset get _root {
    final isMirrored = _direction == TextDirection.rtl && !_place.side.isBeside;
    final along = switch (_look.align) {
      PanelAlign.start => isMirrored ? 1.0 : -1.0,
      PanelAlign.center => 0.0,
      PanelAlign.end => isMirrored ? -1.0 : 1.0,
    };
    return switch (_place.side) {
      PanelSide.top => Alignment(along, 1),
      PanelSide.right => Alignment(-1, along),
      PanelSide.bottom => Alignment(along, -1),
      PanelSide.left => Alignment(1, along),
    }.alongSize(child!.size);
  }

  static const _away = {
    PanelSide.top: Offset(0, -1),
    PanelSide.right: Offset(1, 0),
    PanelSide.bottom: Offset(0, 1),
    PanelSide.left: Offset(-1, 0),
  };

  /// From the coordinates of the panel to those of the window.
  Matrix4 get _toWindow {
    final presence = _look.scene.presence;
    final scale = presence.valueOf(PlacedMove.scale) ?? 1;
    final travel = presence.valueOf(PlacedMove.travel) ?? 0;
    final at = _place.position + _away[_place.side]! * travel + _root;
    return Matrix4.translationValues(at.dx, at.dy, 0)
      ..scaleByDouble(scale, scale, 1, 1)
      ..translateByDouble(-_root.dx, -_root.dy, 0, 1);
  }

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) =>
      transform.multiply(_toWindow);

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      result.addWithPaintTransform(
        transform: _toWindow,
        position: position,
        hitTest: (result, position) =>
            child!.hitTest(result, position: position),
      );

  final _layer = LayerHandle<TransformLayer>();

  @override
  void paint(PaintingContext context, Offset offset) {
    final toWindow = _toWindow;
    if (MatrixUtils.getAsTranslation(toWindow) case final at?) {
      _layer.layer = null;
      context.paintChild(child!, offset + at);
      return;
    }
    _layer.layer = context.pushTransform(
      needsCompositing,
      offset,
      toWindow,
      (context, offset) => context.paintChild(child!, offset),
      oldLayer: _layer.layer,
    );
  }

  @override
  void dispose() {
    _layer.layer = null;
    super.dispose();
  }
}
