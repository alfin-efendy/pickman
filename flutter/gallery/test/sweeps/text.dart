// Text follows the size that the user has set (R12): at 200% nothing overflows and no text is cut.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import 'alone.dart';

/// The components with one-line texts, which may end with an ellipsis, as section 1 of
/// docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md names them. Where only one part of
/// the component is meant, it stands behind the name: the open list of a Select wraps its rows. A
/// closed Combobox is a closed Select in Flutter.
const _oneLine = {
  'Button': null,
  'Toggle': null,
  'Toggle Group': null,
  'Tabs': 'tab',
  'Badge': null,
  'Dropdown Menu': 'row',
  'Select': 'trigger',
  'Combobox': 'trigger',
};

/// Less than this is rounding, and nobody sees it.
const _least = 0.5;

/// What of [example] does not find room at [textScale], before its steps and after them. An empty list
/// says that all of it does.
Future<List<String>> cutsOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
  double textScale = 2,
}) async {
  // Flutter itself reports what overflows, once for each widget, while it draws.
  final overflows = <String>{};
  final before = FlutterError.onError;
  FlutterError.onError = (details) =>
      overflows.add(details.exceptionAsString().split('\n').first);
  try {
    return await faultsOf(
      tester,
      example,
      (alone) async => [
        ...overflows,
        ..._cutTexts(WidgetsBinding.instance.rootElement!, contract),
      ],
      contract: contract,
      textScale: textScale,
    );
  } finally {
    FlutterError.onError = before;
  }
}

List<String> _cutTexts(Element root, CaseContract? contract) {
  final faults = <String>[];
  void visit(Element element) {
    if (element is RenderObjectElement) {
      final (text, why) = switch (element.renderObject) {
        final RenderParagraph text => (
          text.text.toPlainText(),
          _cutOf(text, mayEnd: _isOneLine(element, contract)),
        ),
        final RenderEditable field => (
          field.text?.toPlainText() ?? '',
          field.size.height < field.preferredLineHeight - _least
              ? 'its field is lower than its line'
              : _cutAround(field, Offset.zero & field.size),
        ),
        _ => ('', null),
      };
      if (why != null && text.trim() != '') {
        faults.add('the text "$text" is cut: $why');
      }
    }
    element.debugVisitOnstageChildren(visit);
  }

  visit(root);
  return faults;
}

/// Why a text is not there as a whole, or null when it is. One that [mayEnd] early does so with an
/// ellipsis, on one line.
String? _cutOf(RenderParagraph text, {required bool mayEnd}) {
  final needs = text.textSize;
  final room = text.size;
  final endsEarly = text.didExceedMaxLines;
  final hasEllipsis =
      text.overflow == TextOverflow.ellipsis &&
      (text.maxLines == 1 || !text.softWrap);
  if (endsEarly && !(mayEnd && hasEllipsis))
    return _seen(text, 'it ends early');
  if (needs.width > room.width + _least ||
      needs.height > room.height + _least) {
    return _seen(text, 'it needs ${_size(needs)} and has ${_size(room)}');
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

/// [why], unless nobody sees the text anyway.
String? _seen(RenderBox text, String why) => _isHidden(text) ? null : why;

/// What around a text cuts a piece of it off, or null when nothing does. Where something scrolls, a
/// text may lie outside: the user reaches it.
String? _cutAround(RenderBox text, Rect piece) {
  if (_isHidden(text)) return null;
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

/// Whether a text is one of the one-line texts. What stands above the page, such as the panel of a
/// menu, may be no child of its component, and then belongs to the component of the page.
bool _isOneLine(Element text, CaseContract? contract) {
  final parts = <String>{};
  bool? found;
  text.visitAncestorElements((element) {
    if (element.widget case Part(:final name)) {
      parts.add(name.split('/').first);
    }
    final type = '${element.widget.runtimeType}';
    for (final MapEntry(key: name, value: part) in _oneLine.entries) {
      if (type == 'Pm${name.replaceAll(' ', '')}') {
        found = part == null || parts.contains(part);
      }
    }
    return found == null;
  });
  return found ?? parts.contains(_oneLine[contract?.name]);
}
