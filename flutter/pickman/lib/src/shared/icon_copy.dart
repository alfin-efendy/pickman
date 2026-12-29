/// An icon that stands in the tree once and is drawn a second time in another colour, as the pill shows it.
///
/// An icon may be any widget of the application, with a key, a state or a movement of its own, so it
/// cannot be built twice. [IconSource] marks it, and [IconCopy] draws again what it has drawn.
library;

import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import 'entry_places.dart';

/// Marks [child] as the icon of the entry [id], of which an [IconCopy] draws a copy.
class IconSource extends SingleChildRenderObjectWidget {
  const IconSource({
    super.key,
    required this.icons,
    required this.id,
    required super.child,
  });

  final EntryPlaces icons;
  final Object id;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderSource(icons, id, _colorAt(context));

  @override
  void updateRenderObject(BuildContext context, RenderObject renderObject) =>
      (renderObject as _RenderSource)
        ..move(icons, id)
        ..color = _colorAt(context);
}

/// The colour that `ContentColor` gives to an icon there.
Color? _colorAt(BuildContext context) =>
    DefaultTextStyle.of(context).style.color;

class _RenderSource extends RenderEntryPlace {
  _RenderSource(super.places, super.id, this.color);

  /// The one that the icon has been given.
  Color? color;

  Offset _paintedAt = Offset.zero;

  @override
  void paint(PaintingContext context, Offset offset) {
    _paintedAt = offset;
    super.paint(context, offset);
  }

  /// Draws the icon at [offset] and with [to] wherever it has taken the colour that it was given. What has
  /// a colour of its own keeps it.
  ui.Picture copy(Offset offset, Color? to) {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)
      ..translate(offset.dx - _paintedAt.dx, offset.dy - _paintedAt.dy);
    final swap = _Swap(color ?? _nothing, to ?? _nothing);
    final layer = LayerHandle(ContainerLayer());
    // At the place where it was painted, because some objects keep what they have worked out for it.
    child!.paint(
      _CopyContext(layer.layer!, _CopyCanvas(canvas, swap), swap),
      _paintedAt,
    );
    layer.layer = null;
    return recorder.endRecording();
  }
}

const _nothing = Color(0x00000000);

/// The copy of the icon of the entry [id], as large as [size] and in the colour around it.
class IconCopy extends LeafRenderObjectWidget {
  const IconCopy({
    super.key,
    required this.icons,
    required this.id,
    required this.size,
  });

  final EntryPlaces icons;
  final Object id;
  final double size;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderCopy(this, _colorAt(context));

  @override
  void updateRenderObject(BuildContext context, RenderObject renderObject) =>
      (renderObject as _RenderCopy).show(this, _colorAt(context));
}

class _RenderCopy extends RenderBox {
  _RenderCopy(this._look, this._color);

  IconCopy _look;
  Color? _color;

  void show(IconCopy look, Color? color) {
    if (look.size != _look.size) markNeedsLayout();
    _look = look;
    _color = color;
    markNeedsPaint();
  }

  @override
  bool get alwaysNeedsCompositing => true;

  @override
  Size computeDryLayout(BoxConstraints constraints) =>
      constraints.constrain(Size.square(_look.size));

  @override
  void performLayout() => size = computeDryLayout(constraints);

  @override
  double computeMinIntrinsicWidth(double height) => _look.size;

  @override
  double computeMaxIntrinsicWidth(double height) => _look.size;

  @override
  double computeMinIntrinsicHeight(double width) => _look.size;

  @override
  double computeMaxIntrinsicHeight(double width) => _look.size;

  @override
  void paint(PaintingContext context, Offset offset) =>
      context.addLayer(_CopyLayer(() => _draw(offset)));

  /// Null while there is no icon to draw.
  ui.Picture? _draw(Offset offset) => switch (_look.icons.at(_look.id)) {
    final _RenderSource source when source.attached && source.hasSize =>
      source.copy(offset, _color),
    _ => null,
  };
}

/// Draws the copy each time that a frame is put together, and not when what is around it is painted. An icon
/// that moves may paint itself again alone, or only change its opacity, and nothing around it hears of that.
class _CopyLayer extends Layer {
  _CopyLayer(this._draw);

  final ui.Picture? Function() _draw;
  ui.Picture? _picture;

  @override
  bool get alwaysNeedsAddToScene => true;

  @override
  void addToScene(ui.SceneBuilder builder) {
    _picture?.dispose();
    _picture = _draw();
    if (_picture case final picture?) builder.addPicture(Offset.zero, picture);
  }

  @override
  void dispose() {
    _picture?.dispose();
    _picture = null;
    super.dispose();
  }

  @override
  bool findAnnotations<S extends Object>(
    AnnotationResult<S> result,
    Offset localPosition, {
    required bool onlyFirst,
  }) => false;
}

/// One colour in place of another one.
class _Swap {
  const _Swap(this.from, this.to);

  final Color from;
  final Color to;

  /// [color], or [to] when it is [from]. One that shines through more than [from] does so in [to] too.
  Color color(Color color) {
    // A Paint keeps less of a colour than a Color does.
    bool isSame(double one, double other) => (one - other).abs() < 0.002;
    final isFrom =
        isSame(color.r, from.r) &&
        isSame(color.g, from.g) &&
        isSame(color.b, from.b);
    if (!isFrom || from.a == 0) return color;
    return to.withValues(alpha: (to.a * color.a / from.a).clamp(0, 1));
  }

  Paint paint(Paint paint) {
    final filter = paint.colorFilter;
    final next = color(paint.color);
    // Flutter gives an image one colour with this filter.
    final isTinted = filter == ColorFilter.mode(from, BlendMode.srcIn);
    if (next == paint.color && !isTinted) return paint;
    return Paint.from(paint)
      ..color = next
      ..colorFilter = isTinted ? ColorFilter.mode(to, BlendMode.srcIn) : filter;
  }

  InlineSpan span(InlineSpan span) {
    if (span is! TextSpan) return span;
    final style = span.style;
    return TextSpan(
      text: span.text,
      style: switch (style?.color) {
        final own? => style!.copyWith(color: color(own)),
        null => style,
      },
      children: [...?span.children?.map(this.span)],
    );
  }
}

/// Paints what stands in an icon on one canvas. The layers of the first drawing belong to that one, so here
/// what they do is done on the canvas. What no canvas can do, such as a video or a blur of what lies
/// behind, is left out.
class _CopyContext extends PaintingContext {
  _CopyContext(ContainerLayer unused, this._canvas, this._swap)
    : super(unused, Rect.largest);

  final Canvas _canvas;
  final _Swap _swap;

  @override
  Canvas get canvas => _canvas;

  @override
  void paintChild(RenderObject child, Offset offset) {
    if (child is RenderParagraph && _swapsText(child, offset)) return;
    if (!child.isRepaintBoundary) return child.paint(this, offset);
    // It paints itself from zero, and its layer has its place and its opacity.
    canvas
      ..save()
      ..translate(offset.dx, offset.dy);
    pushLayer(
      child.updateCompositedLayer(oldLayer: null),
      child.paint,
      Offset.zero,
    );
    canvas.restore();
  }

  /// A text has its colour from when it was laid out, so it is laid out again. One with widgets in it stays
  /// as it is.
  bool _swapsText(RenderParagraph text, Offset offset) {
    if (!text.text.visitChildren((span) => span is TextSpan)) return false;
    final isCut = text.overflow == TextOverflow.ellipsis;
    final RenderParagraph(:constraints) = text;
    TextPainter(
        text: _swap.span(text.text),
        textAlign: text.textAlign,
        textDirection: text.textDirection,
        textScaler: text.textScaler,
        maxLines: text.maxLines,
        ellipsis: isCut ? '\u2026' : null,
        locale: text.locale,
        strutStyle: text.strutStyle,
        textWidthBasis: text.textWidthBasis,
        textHeightBehavior: text.textHeightBehavior,
      )
      ..layout(
        minWidth: constraints.minWidth,
        maxWidth: text.softWrap || isCut
            ? constraints.maxWidth
            : double.infinity,
      )
      ..paint(canvas, offset)
      ..dispose();
    return true;
  }

  @override
  void addLayer(Layer layer) {}

  @override
  void pushLayer(
    ContainerLayer childLayer,
    PaintingContextCallback painter,
    Offset offset, {
    Rect? childPaintBounds,
  }) {
    final paint = switch (childLayer) {
      OpacityLayer(:final alpha?) when alpha < 255 =>
        Paint()..color = Color.fromARGB(alpha, 0, 0, 0),
      ColorFilterLayer(:final colorFilter?) =>
        Paint()..colorFilter = colorFilter,
      ImageFilterLayer(:final imageFilter?) =>
        Paint()..imageFilter = imageFilter,
      ShaderMaskLayer() => Paint(),
      _ => null,
    };
    if (paint == null) return painter(this, offset);
    canvas.saveLayer(null, paint);
    painter(this, offset);
    if (childLayer case ShaderMaskLayer(
      :final shader?,
      :final maskRect?,
      :final blendMode?,
    )) {
      canvas
        ..save()
        ..translate(maskRect.left, maskRect.top)
        ..drawRect(
          Offset.zero & maskRect.size,
          Paint()
            ..shader = shader
            ..blendMode = blendMode,
        )
        ..restore();
    }
    canvas.restore();
  }

  // Paint on the canvas but return the original layer. The render object stores the return value
  // even on this second paint, so returning null would make it lose its attached layer.

  @override
  ClipRectLayer? pushClipRect(
    bool needsCompositing,
    Offset offset,
    Rect clipRect,
    PaintingContextCallback painter, {
    Clip clipBehavior = Clip.hardEdge,
    ClipRectLayer? oldLayer,
  }) =>
      super.pushClipRect(
        false,
        offset,
        clipRect,
        painter,
        clipBehavior: clipBehavior,
      ) ??
      oldLayer;

  @override
  ClipRRectLayer? pushClipRRect(
    bool needsCompositing,
    Offset offset,
    Rect bounds,
    RRect clipRRect,
    PaintingContextCallback painter, {
    Clip clipBehavior = Clip.antiAlias,
    ClipRRectLayer? oldLayer,
  }) =>
      super.pushClipRRect(
        false,
        offset,
        bounds,
        clipRRect,
        painter,
        clipBehavior: clipBehavior,
      ) ??
      oldLayer;

  @override
  ClipRSuperellipseLayer? pushClipRSuperellipse(
    bool needsCompositing,
    Offset offset,
    Rect bounds,
    RSuperellipse clipRSuperellipse,
    PaintingContextCallback painter, {
    Clip clipBehavior = Clip.antiAlias,
    ClipRSuperellipseLayer? oldLayer,
  }) =>
      super.pushClipRSuperellipse(
        false,
        offset,
        bounds,
        clipRSuperellipse,
        painter,
        clipBehavior: clipBehavior,
      ) ??
      oldLayer;

  @override
  ClipPathLayer? pushClipPath(
    bool needsCompositing,
    Offset offset,
    Rect bounds,
    Path clipPath,
    PaintingContextCallback painter, {
    Clip clipBehavior = Clip.antiAlias,
    ClipPathLayer? oldLayer,
  }) =>
      super.pushClipPath(
        false,
        offset,
        bounds,
        clipPath,
        painter,
        clipBehavior: clipBehavior,
      ) ??
      oldLayer;

  @override
  TransformLayer? pushTransform(
    bool needsCompositing,
    Offset offset,
    Matrix4 transform,
    PaintingContextCallback painter, {
    TransformLayer? oldLayer,
  }) => super.pushTransform(false, offset, transform, painter) ?? oldLayer;

  @override
  ColorFilterLayer pushColorFilter(
    Offset offset,
    ColorFilter colorFilter,
    PaintingContextCallback painter, {
    ColorFilterLayer? oldLayer,
  }) {
    final layer = oldLayer ?? ColorFilterLayer(colorFilter: colorFilter);
    pushLayer(layer, painter, offset);
    return layer;
  }

  @override
  OpacityLayer pushOpacity(
    Offset offset,
    int alpha,
    PaintingContextCallback painter, {
    OpacityLayer? oldLayer,
  }) {
    final layer = oldLayer ?? OpacityLayer(alpha: alpha, offset: offset);
    canvas
      ..save()
      ..translate(offset.dx, offset.dy);
    pushLayer(layer, painter, Offset.zero);
    canvas.restore();
    return layer;
  }
}

/// A canvas on which one colour takes the place of another one.
class _CopyCanvas implements Canvas {
  const _CopyCanvas(this._to, this._swap);

  final Canvas _to;
  final _Swap _swap;

  Paint _paint(Paint paint) => _swap.paint(paint);

  /// A later Flutter may have a method that is not here yet.
  @override
  dynamic noSuchMethod(Invocation invocation) => null;

  @override
  void save() => _to.save();

  @override
  void saveLayer(Rect? bounds, Paint paint) =>
      _to.saveLayer(bounds, _paint(paint));

  @override
  void restore() => _to.restore();

  @override
  void restoreToCount(int count) => _to.restoreToCount(count);

  @override
  int getSaveCount() => _to.getSaveCount();

  @override
  void translate(double dx, double dy) => _to.translate(dx, dy);

  @override
  void scale(double sx, [double? sy]) => _to.scale(sx, sy);

  @override
  void rotate(double radians) => _to.rotate(radians);

  @override
  void skew(double sx, double sy) => _to.skew(sx, sy);

  @override
  void transform(Float64List matrix4) => _to.transform(matrix4);

  @override
  Float64List getTransform() => _to.getTransform();

  @override
  void clipRect(
    Rect rect, {
    ui.ClipOp clipOp = ui.ClipOp.intersect,
    bool doAntiAlias = true,
  }) => _to.clipRect(rect, clipOp: clipOp, doAntiAlias: doAntiAlias);

  @override
  void clipRRect(RRect rrect, {bool doAntiAlias = true}) =>
      _to.clipRRect(rrect, doAntiAlias: doAntiAlias);

  @override
  void clipRSuperellipse(
    RSuperellipse rsuperellipse, {
    bool doAntiAlias = true,
  }) => _to.clipRSuperellipse(rsuperellipse, doAntiAlias: doAntiAlias);

  @override
  void clipPath(Path path, {bool doAntiAlias = true}) =>
      _to.clipPath(path, doAntiAlias: doAntiAlias);

  @override
  Rect getLocalClipBounds() => _to.getLocalClipBounds();

  @override
  Rect getDestinationClipBounds() => _to.getDestinationClipBounds();

  @override
  void drawColor(Color color, BlendMode blendMode) =>
      _to.drawColor(_swap.color(color), blendMode);

  @override
  void drawLine(Offset p1, Offset p2, Paint paint) =>
      _to.drawLine(p1, p2, _paint(paint));

  @override
  void drawPaint(Paint paint) => _to.drawPaint(_paint(paint));

  @override
  void drawRect(Rect rect, Paint paint) => _to.drawRect(rect, _paint(paint));

  @override
  void drawRRect(RRect rrect, Paint paint) =>
      _to.drawRRect(rrect, _paint(paint));

  @override
  void drawDRRect(RRect outer, RRect inner, Paint paint) =>
      _to.drawDRRect(outer, inner, _paint(paint));

  @override
  void drawRSuperellipse(RSuperellipse rsuperellipse, Paint paint) =>
      _to.drawRSuperellipse(rsuperellipse, _paint(paint));

  @override
  void drawOval(Rect rect, Paint paint) => _to.drawOval(rect, _paint(paint));

  @override
  void drawCircle(Offset c, double radius, Paint paint) =>
      _to.drawCircle(c, radius, _paint(paint));

  @override
  void drawArc(
    Rect rect,
    double startAngle,
    double sweepAngle,
    bool useCenter,
    Paint paint,
  ) => _to.drawArc(rect, startAngle, sweepAngle, useCenter, _paint(paint));

  @override
  void drawPath(Path path, Paint paint) => _to.drawPath(path, _paint(paint));

  @override
  void drawImage(ui.Image image, Offset offset, Paint paint) =>
      _to.drawImage(image, offset, _paint(paint));

  @override
  void drawImageRect(ui.Image image, Rect src, Rect dst, Paint paint) =>
      _to.drawImageRect(image, src, dst, _paint(paint));

  @override
  void drawImageNine(ui.Image image, Rect center, Rect dst, Paint paint) =>
      _to.drawImageNine(image, center, dst, _paint(paint));

  @override
  void drawPicture(ui.Picture picture) => _to.drawPicture(picture);

  @override
  void drawParagraph(ui.Paragraph paragraph, Offset offset) =>
      _to.drawParagraph(paragraph, offset);

  @override
  void drawPoints(ui.PointMode pointMode, List<Offset> points, Paint paint) =>
      _to.drawPoints(pointMode, points, _paint(paint));

  @override
  void drawRawPoints(ui.PointMode pointMode, Float32List points, Paint paint) =>
      _to.drawRawPoints(pointMode, points, _paint(paint));

  @override
  void drawVertices(ui.Vertices vertices, BlendMode blendMode, Paint paint) =>
      _to.drawVertices(vertices, blendMode, _paint(paint));

  @override
  void drawAtlas(
    ui.Image atlas,
    List<RSTransform> transforms,
    List<Rect> rects,
    List<Color>? colors,
    BlendMode? blendMode,
    Rect? cullRect,
    Paint paint,
  ) => _to.drawAtlas(
    atlas,
    transforms,
    rects,
    colors,
    blendMode,
    cullRect,
    _paint(paint),
  );

  @override
  void drawRawAtlas(
    ui.Image atlas,
    Float32List rstTransforms,
    Float32List rects,
    Int32List? colors,
    BlendMode? blendMode,
    Rect? cullRect,
    Paint paint,
  ) => _to.drawRawAtlas(
    atlas,
    rstTransforms,
    rects,
    colors,
    blendMode,
    cullRect,
    _paint(paint),
  );

  @override
  void drawShadow(
    Path path,
    Color color,
    double elevation,
    bool transparentOccluder,
  ) => _to.drawShadow(path, _swap.color(color), elevation, transparentOccluder);
}
