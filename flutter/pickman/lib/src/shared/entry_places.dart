/// Where the entries of a group stand, for what is drawn once for all of them: the pill of a Toggle
/// Group and of Tabs, the dot of a Radio Group, and the focus line.
library;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// The entries of one group, by their ids. It tells its listeners when the focus line comes or goes.
class EntryPlaces extends ChangeNotifier {
  final _all = <Object, RenderEntryPlace>{};

  /// What is drawn of an entry, or null when it is not there.
  RenderEntryPlace? at(Object id) => _all[id];

  /// The place of an entry in the coordinates of [within], or null when there is none. It holds only
  /// once the layout is done, so whoever draws asks while it paints.
  Rect? placeOf(Object id, {required RenderObject within}) {
    final entry = _all[id];
    if (entry == null || !entry.attached || !entry.hasSize) return null;
    return MatrixUtils.transformRect(
      entry.getTransformTo(within),
      Offset.zero & entry.size,
    );
  }

  /// The focus line that each entry shows now.
  Iterable<({Object id, Color color})> get rings => [
    for (final MapEntry(key: id, value: entry) in _all.entries)
      if (entry._ring case final color?) (id: id, color: color),
  ];

  void _changed() => notifyListeners();
}

/// Marks [child] as the place of the entry [id].
class EntryPlace extends SingleChildRenderObjectWidget {
  const EntryPlace({
    super.key,
    required this.places,
    required this.id,
    this.ring,
    required super.child,
  });

  final EntryPlaces places;
  final Object id;

  /// The colour of its focus line while that shows. It is drawn over the neighbours, which an entry
  /// cannot do by itself.
  final Color? ring;

  @override
  RenderEntryPlace createRenderObject(BuildContext context) =>
      RenderEntryPlace(places, id, ring);

  @override
  void updateRenderObject(
    BuildContext context,
    RenderEntryPlace renderObject,
  ) => renderObject
    ..move(places, id)
    ..ring = ring;
}

class RenderEntryPlace extends RenderProxyBox {
  RenderEntryPlace(this._places, this._id, [this._ring]);

  EntryPlaces _places;
  Object _id;

  Color? _ring;
  set ring(Color? value) {
    if (value == _ring) return;
    _ring = value;
    _places._changed();
  }

  void move(EntryPlaces places, Object id) {
    if (places == _places && id == _id) return;
    _leave();
    _places = places;
    _id = id;
    if (attached) _places._all[_id] = this;
  }

  void _leave() {
    // Another entry may stand there already.
    if (_places._all[_id] == this) _places._all.remove(_id);
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _places._all[_id] = this;
  }

  @override
  void detach() {
    _leave();
    super.detach();
  }
}
