import 'package:flutter/rendering.dart';

import '../theme/moving.dart';
import 'entry_places.dart';

/// What is drawn once for a whole group and goes from entry to entry, such as a pill or a dot. Lay it
/// over the group with `Positioned.fill`.
///
/// It learns where its entry stands while it paints, because only then the group has its layout, whatever
/// has changed it.
abstract class RenderEntryFollower extends RenderProxyBox {
  RenderEntryFollower(this._moving, {required this._places, required this._at});

  /// All that moves in it.
  final List<MovingValue> _moving;

  /// Without any, it stands in one entry alone and fills it.
  EntryPlaces? _places;
  set places(EntryPlaces? value) {
    if (value == _places) return;
    _places = value;
    markNeedsPaint();
  }

  /// The id of the entry that it goes to, or null when nothing is chosen.
  Object? _at;
  set at(Object? value) {
    if (value == _at) return;
    _at = value;
    markNeedsPaint();
  }

  /// The entry that it went to when it was last painted.
  Object? _last;

  /// The place of that one. It stays when nothing is chosen any more.
  Rect? get place => _place;
  Rect? _place;

  /// While it follows its entry it paints already.
  var _isFollowing = false;

  void _moved() {
    if (!_isFollowing) markNeedsPaint();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    for (final value in _moving) {
      value.addListener(_moved);
    }
  }

  @override
  void detach() {
    for (final value in _moving) {
      value.removeListener(_moved);
    }
    super.detach();
  }

  /// Goes to [place]. It [glides] there from another entry, and stands there at once where nothing was
  /// chosen before, or when its entry has another place because the window, the text or the order has
  /// changed.
  void go(Rect place, {required bool glides});

  /// Whether it is on its way to an entry.
  bool get isGoing;

  /// Every painting begins with it.
  void follow() {
    final at = _at;
    final place = switch ((at, _places)) {
      (null, _) => null,
      (_, null) => Offset.zero & size,
      (final at?, final places?) => places.placeOf(at, within: this),
    };
    if (place != null) {
      _isFollowing = true;
      go(place, glides: _last != null && (_last != at || isGoing));
      _isFollowing = false;
      _place = place;
    }
    _last = at;
  }
}
