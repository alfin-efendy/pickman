/// Where the entries of a group stand, for what is drawn once for all of them: the pill of a Toggle
/// Group and of Tabs, the dot of a Radio Group, and the focus line.
library;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// The entries of one group, by their index. It tells its listeners when the focus line comes or goes.
class EntryPlaces extends ChangeNotifier {
  final _all = <int, RenderEntryPlace>{};

  /// The place of an entry in the coordinates of [within], or null when there is none. It holds only
  /// once the layout is done, so whoever draws asks while it paints.
  Rect? placeOf(int index, {required RenderObject within}) {
    final entry = _all[index];
    if (entry == null || !entry.attached || !entry.hasSize) return null;
    return MatrixUtils.transformRect(
      entry.getTransformTo(within),
      Offset.zero & entry.size,
    );
  }

  /// The focus line that each entry shows now.
  Iterable<({int index, Color color})> get rings => [
    for (final MapEntry(key: index, value: entry) in _all.entries)
      if (entry._ring case final color?) (index: index, color: color),
  ];

  void _changed() => notifyListeners();
}

/// Marks [child] as the place of the entry [index].
class EntryPlace extends SingleChildRenderObjectWidget {
  const EntryPlace({
    super.key,
    required this.places,
    required this.index,
    this.ring,
    required super.child,
  });

  final EntryPlaces places;
  final int index;

  /// The colour of its focus line while that shows. It is drawn over the neighbours, which an entry
  /// cannot do by itself.
  final Color? ring;

  @override
  RenderEntryPlace createRenderObject(BuildContext context) =>
      RenderEntryPlace(places, index, ring);

  @override
  void updateRenderObject(
    BuildContext context,
    RenderEntryPlace renderObject,
  ) => renderObject
    .._move(places, index)
    ..ring = ring;
}

class RenderEntryPlace extends RenderProxyBox {
  RenderEntryPlace(this._places, this._index, this._ring);

  EntryPlaces _places;
  int _index;

  Color? _ring;
  set ring(Color? value) {
    if (value == _ring) return;
    _ring = value;
    _places._changed();
  }

  void _move(EntryPlaces places, int index) {
    if (places == _places && index == _index) return;
    _leave();
    _places = places;
    _index = index;
    if (attached) _places._all[_index] = this;
  }

  void _leave() {
    // Another entry may stand there already.
    if (_places._all[_index] == this) _places._all.remove(_index);
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _places._all[_index] = this;
  }

  @override
  void detach() {
    _leave();
    super.detach();
  }
}
