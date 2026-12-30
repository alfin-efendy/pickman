/// Where a trigger stands, also while nothing lays it out.
library;

import 'package:flutter/widgets.dart';

/// Follows the place of a trigger in the overlay. A `Panel` makes one for itself.
///
/// A row that its list only keeps, because it is far out of the window, has no place. The trigger then goes on
/// from where it was seen last, as far as the lists around it scroll.
class TriggerPlace {
  Rect _seen = Rect.zero;
  var _isSeen = false;

  /// What scrolls around the trigger, and how far that had scrolled when the trigger was seen last.
  List<ScrollableState> _scrolls = const [];
  var _scrolled = Offset.zero;

  /// Is called whenever what stands around the trigger changes.
  void standIn(BuildContext context) => _scrolls = [
    for (
      var scroll = Scrollable.maybeOf(context);
      scroll != null;
      scroll = Scrollable.maybeOf(scroll.context)
    )
      scroll,
  ];

  /// Takes the place from [info], unless it [stays] where it is.
  void see(OverlayChildLayoutInfo info, {required bool stays}) {
    _isSeen = stays || info.childPaintTransform.determinant() != 0;
    if (stays || !_isSeen) return;
    _seen = MatrixUtils.transformRect(
      info.childPaintTransform,
      Offset.zero & info.childSize,
    );
    _scrolled = _scrolledNow();
  }

  Rect get now => _isSeen ? _seen : _seen.shift(_scrolledNow() - _scrolled);

  /// What moves it without a new layout.
  Listenable get moves => Listenable.merge([
    if (!_isSeen)
      for (final scroll in _scrolls) scroll.position,
  ]);

  /// How far the lists have moved it.
  Offset _scrolledNow() {
    var moved = Offset.zero;
    for (final ScrollableState(:position) in _scrolls) {
      final pixels = position.hasPixels ? position.pixels : 0.0;
      moved += switch (position.axisDirection) {
        AxisDirection.down => Offset(0, -pixels),
        AxisDirection.up => Offset(0, pixels),
        AxisDirection.right => Offset(-pixels, 0),
        AxisDirection.left => Offset(pixels, 0),
      };
    }
    return moved;
  }
}
