// Text follows the size that the user has set (R12): at 200% every text is twice as large, nothing
// overflows and no text is cut.

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman/src/shared/spinner_ring.dart';
import 'package:pickman/src/theme/icon.dart' show iconScaleAt;
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import 'alone.dart';

/// The components with one-line texts, which may end with an ellipsis, as section 1 of
/// docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md names them, and Input Group, whose two
/// texts leave the Input its room. Where only some parts of the component are meant, they stand behind the
/// name: the open list of a Select wraps its rows. A closed Combobox is a closed Select in Flutter.
const oneLine = <String, Set<String>?>{
  'Button': null,
  'Toggle': null,
  'ToggleGroup': null,
  'Tabs': {'tab'},
  'Badge': null,
  'InputGroup': {'startText', 'endText'},
  'DropdownMenu': {'row'},
  'Select': {'trigger'},
  'Combobox': {'trigger'},
};

/// The component whose option `maxLines` lets a text of several lines end with an ellipsis.
const severalLines = 'Typography';

/// Where a text may end early, with an ellipsis: nowhere, on its only line or on the last of several.
enum _End { nowhere, onOneLine, onLastLine }

/// Less than this is rounding, and nobody sees it.
const _least = 0.5;

/// What of [example] does not grow to [textScale] or does not find room there, before its steps and
/// after them. An empty list says that all of it does.
Future<List<String>> cutsOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
  double textScale = 2,
}) async {
  // Flutter itself reports what overflows, once for each widget, while it draws.
  final overflows = <String>{};
  var atUsualSize = false;
  final before = FlutterError.onError;
  FlutterError.onError = (details) {
    if (atUsualSize) return;
    overflows.add(details.exceptionAsString().split('\n').first);
  };
  try {
    return await faultsOf(
      tester,
      example,
      (alone) async {
        final root = WidgetsBinding.instance.rootElement!;
        final faults = [
          ...overflows,
          ..._faultsOfTexts(root, contract, textScale),
        ];
        final drawings = _drawingsIn(root);
        // The last look at the example, so the size of the user does not come back.
        atUsualSize = true;
        tester.platformDispatcher.textScaleFactorTestValue = 1;
        await alone.stage.draw();
        atUsualSize = false;
        return [
          ...faults,
          ..._faultsOfDrawings(drawings, _drawingsIn(root), textScale),
        ];
      },
      contract: contract,
      textScale: textScale,
    );
  } finally {
    FlutterError.onError = before;
  }
}

List<String> _faultsOfTexts(
  Element root,
  CaseContract? contract,
  double textScale,
) {
  final texts = <({String words, String? fault, bool mayBeCopy})>[];
  void visit(Element element) {
    if (element is RenderObjectElement) {
      final object = element.renderObject;
      final (text, scaler, cut) = switch (object) {
        final RenderParagraph text => (
          text.text.toPlainText(),
          text.textScaler,
          _cutOf(text, end: _endOf(element, contract)),
        ),
        final RenderEditable field => (
          field.text?.toPlainText() ?? '',
          field.textScaler,
          field.size.height < field.preferredLineHeight - _least
              ? 'its field is lower than its line'
              : _cutAround(field, Offset.zero & field.size),
        ),
        _ => ('', TextScaler.noScaling, null),
      };
      if (text.trim() != '' && !_isHidden(object)) {
        final grows = _grows(object, scaler, textScale);
        texts.add((
          words: text,
          fault: !grows
              ? 'the text "$text" does not grow with the text size'
              : cut != null
              ? 'the text "$text" is cut: $cut'
              : null,
          mayBeCopy: grows && _isUnheard(object),
        ));
      }
    }
    element.debugVisitOnstageChildren(visit);
  }

  visit(root);
  final whole = {
    for (final text in texts)
      if (text.fault == null) text.words,
  };
  return [
    for (final (:words, :fault, :mayBeCopy) in texts)
      // The pill of Tabs and of a Toggle Group is a window onto the labels in a second colour. No
      // screen reader hears these, and each label stands below them as a whole.
      if (fault != null && !(mayBeCopy && whole.contains(words))) fault,
  ];
}

/// No icon of the kit is smaller at the usual text size: this is the one of Badge.
const _smallestIcon = 12;

/// An icon of the kit or a Spinner, as it is drawn.
typedef _Drawing = ({
  String name,
  double width,

  /// How much larger icons are where it stands. An example may set a text size of its own.
  double iconScale,
  bool isOverNeighbour,
});

/// The icons of the kit and the Spinners, whatever holds them, in the order of the page.
List<_Drawing> _drawingsIn(Element root) {
  final drawings = <_Drawing>[];
  void visit(Element element) {
    final name = switch (element.widget) {
      PmIcon(:final icon) =>
        'the icon ${PmIcons.all.entries.firstWhere((one) => one.value == icon).key}',
      SpinnerRing() => 'a Spinner',
      _ => null,
    };
    if (name != null) {
      final object = element.renderObject! as RenderBox;
      drawings.add((
        name: name,
        width: _placeOf(object).width,
        iconScale: iconScaleAt(MediaQuery.textScalerOf(element)),
        isOverNeighbour: _isOverNeighbour(object),
      ));
    }
    element.debugVisitOnstageChildren(visit);
  }

  visit(root);
  return drawings;
}

/// What is wrong with [drawings], which are as large as [usual] at the usual text size.
List<String> _faultsOfDrawings(
  List<_Drawing> drawings,
  List<_Drawing> usual,
  double textScale,
) {
  // A page that is laid out in another way at a larger size may show others.
  final areTheSame = listEquals(
    [for (final one in drawings) one.name],
    [for (final one in usual) one.name],
  );
  return [
    for (final (index, drawing) in drawings.indexed)
      if (_faultOfDrawing(drawing, areTheSame ? usual[index] : null, textScale)
          case final fault?)
        '${drawing.name} $fault',
  ];
}

String? _faultOfDrawing(_Drawing drawing, _Drawing? usual, double textScale) {
  final right = usual == null
      ? null
      : usual.width * drawing.iconScale / usual.iconScale;
  if (drawing.width <
      math.max(_smallestIcon * textScale, right ?? 0) - _least) {
    return 'does not grow with the text size';
  }
  if (right != null && drawing.width > right * 1.05 + _least) {
    return 'grows more than the text';
  }
  return drawing.isOverNeighbour
      ? 'is larger than its part and lies over what stands beside it'
      : null;
}

/// Where something stands in the window.
Rect _placeOf(RenderBox box) =>
    MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);

/// Whether a drawing is larger than what holds it, and is seen over what stands beside that.
bool _isOverNeighbour(RenderBox drawing) {
  var seen = _placeOf(drawing);
  RenderObject child = drawing;
  for (var parent = drawing.parent; parent != null; parent = parent.parent) {
    // In a Stack, one thing may stand over another on purpose.
    if (child.parentData is StackParentData) return false;
    // What is moved or turned leaves its own place on purpose, and is no larger for it.
    final isMoved =
        child is RenderTransform || child is RenderFractionalTranslation;
    if (child is RenderBox && !isMoved && !_holds(_placeOf(child), seen)) {
      var isOver = false;
      parent.visitChildren((other) {
        if (other != child) isOver = isOver || _drawsIn(other, seen);
      });
      if (isOver) return true;
    }
    if (parent.describeApproximatePaintClip(child) case final clip?) {
      seen = seen.intersect(
        MatrixUtils.transformRect(parent.getTransformTo(null), clip),
      );
      if (seen.isEmpty) return false;
    }
    child = parent;
  }
  return false;
}

/// Whether [object], or something in it, draws in [place]. A gap is a box too, and draws nothing.
bool _drawsIn(RenderObject object, Rect place) {
  final isDrawn = switch (object) {
    RenderParagraph() ||
    RenderEditable() ||
    RenderImage() ||
    RenderDecoratedBox() => true,
    RenderCustomPaint(:final painter, :final foregroundPainter) =>
      painter != null || foregroundPainter != null,
    _ => false,
  };
  if (isDrawn) {
    final shared = _placeOf(object as RenderBox).intersect(place);
    if (shared.width > _least && shared.height > _least) return true;
  }
  var draws = false;
  object.visitChildren((child) => draws = draws || _drawsIn(child, place));
  return draws;
}

/// Whether a text is as large as the user asks for, by itself or with the line that it stands in.
bool _grows(RenderObject text, TextScaler scaler, double textScale) {
  // At least 1, because the depth counts too: a button that shrinks a little under the finger is no
  // fault.
  final around = text.getTransformTo(null).getMaxScaleOnAxis();
  return scaler.scale(1) * around > textScale - 0.01;
}

/// Why a text is not there as a whole, or null when it is.
String? _cutOf(RenderParagraph text, {required _End end}) {
  final needs = text.textSize;
  final room = text.size;
  final endsWell =
      text.overflow == TextOverflow.ellipsis &&
      switch (end) {
        _End.nowhere => false,
        _End.onOneLine => text.maxLines == 1 || !text.softWrap,
        _End.onLastLine => text.maxLines != null,
      };
  if (text.didExceedMaxLines && !endsWell) return 'it ends early';
  if (needs.width > room.width + _least ||
      needs.height > room.height + _least) {
    return 'it needs ${_size(needs)} and has ${_size(room)}';
  }
  // From the first letter to the last, and not as wide as the box, which may be much wider.
  final letters = text.getBoxesForSelection(
    TextSelection(
      baseOffset: 0,
      extentOffset: text.text.toPlainText(includeSemanticsLabels: false).length,
    ),
  );
  if (letters.isEmpty) return null;
  final all = letters
      .map((box) => box.toRect())
      .reduce((one, other) => one.expandToInclude(other));
  return _cutAround(text, Rect.fromLTRB(all.left, 0, all.right, needs.height));
}

/// What around a text cuts a piece of it off, or null when nothing does. Where something scrolls, a
/// text may lie outside: the user reaches it.
String? _cutAround(RenderBox text, Rect piece) {
  var rect = piece;
  RenderObject child = text;
  for (var parent = text.parent; parent != null; parent = parent.parent) {
    if (parent is RenderView) {
      return _holds(Offset.zero & parent.size, rect)
          ? null
          : 'it leaves the window';
    }
    final transform = Matrix4.identity();
    parent.applyPaintTransform(child, transform);
    rect = MatrixUtils.transformRect(transform, rect);
    if (parent case final RenderBox box && RenderAbstractViewport()) {
      rect = _scrolledTo(box, rect);
    }
    final clip = parent.describeApproximatePaintClip(child);
    // Folded up on purpose, as the content of something that is closed.
    if (clip != null && clip.isEmpty) return null;
    if (clip != null && !_holds(clip, rect)) {
      return 'something around it is too small';
    }
    child = parent;
  }
  return null;
}

bool _isHidden(RenderObject object) {
  for (RenderObject? one = object; one != null; one = one.parent) {
    if (one is RenderOpacity && one.opacity == 0) return true;
    if (one is RenderAnimatedOpacity && one.opacity.value == 0) return true;
  }
  return false;
}

/// Whether something around a text hides it from screen readers.
bool _isUnheard(RenderObject text) {
  for (RenderObject? one = text; one != null; one = one.parent) {
    if (one is RenderExcludeSemantics && one.excluding) return true;
    if (one is RenderSemanticsAnnotations && one.excludeSemantics) return true;
  }
  return false;
}

/// Where a piece stands once the user has scrolled to it, in the coordinates of what scrolls.
Rect _scrolledTo(RenderBox viewport, Rect piece) {
  // That of SingleChildScrollView is private, and both kinds have an axis.
  final axis = (viewport as dynamic).axis as Axis;
  final room = viewport.size;
  return axis == Axis.vertical
      ? Rect.fromLTWH(
          piece.left,
          0,
          piece.width,
          piece.height.clamp(0, room.height),
        )
      : Rect.fromLTWH(
          0,
          piece.top,
          piece.width.clamp(0, room.width),
          piece.height,
        );
}

bool _holds(Rect outer, Rect inner) =>
    outer.inflate(_least).expandToInclude(inner) == outer.inflate(_least);

String _size(Size size) =>
    '${size.width.toStringAsFixed(1)} by ${size.height.toStringAsFixed(1)}';

/// Where a text may end early. What stands above the page, such as the panel of a menu, may be no
/// child of its component, and then belongs to the component of the page.
_End _endOf(Element text, CaseContract? contract) {
  final parts = <String>{};
  _End oneLineIf(bool isOne) => isOne ? _End.onOneLine : _End.nowhere;
  _End? found;
  text.visitAncestorElements((element) {
    if (element.widget case Part(:final name)) {
      parts.add(name.split('/').first);
    }
    final type = '${element.widget.runtimeType}';
    if (type == 'Pm$severalLines') found = _End.onLastLine;
    for (final MapEntry(key: name, value: meant) in oneLine.entries) {
      if (type == 'Pm$name') {
        found = oneLineIf(meant == null || meant.any(parts.contains));
      }
    }
    return found == null;
  });
  return found ??
      oneLineIf(oneLine[contract?.name]?.any(parts.contains) ?? false);
}
