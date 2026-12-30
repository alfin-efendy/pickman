// How many objects of each class are held in memory, and how often they stand in a list. A listener that is
// left behind is in no tree and in no list that a test may read, but the closure of it is here.

import 'dart:convert';
import 'dart:developer';
import 'dart:io';
import 'dart:typed_data';

/// What memory holds, by the name of a class: how many objects of it there are in [all], and in [inLists]
/// how many places in lists hold one. An object that was put into a list twice counts once in the first and
/// twice in the second. The listeners of a `ChangeNotifier`, the observers of the application and the
/// handlers of the keyboard are such lists.
typedef Held = ({Map<String, int> all, Map<String, int> inLists});

/// The objects that something still holds: every closure, which is called `_Closure`, and what has a class
/// outside of Dart itself. What Dart and the engine keep for themselves grows with each frame and is left out.
///
/// Dart writes all of its memory into a file, in the format of runtime/vm/service/heap_snapshot.md. That
/// holds what is only waiting to be collected too, so what counts is found from the root.
Held objectsHeld() {
  final folder = Directory.systemTemp.createTempSync('pickman-heap');
  try {
    final file = File('${folder.path}/heap');
    NativeRuntime.writeHeapSnapshotToFile(file.path);
    return _Snapshot(file.readAsBytesSync()).count();
  } finally {
    folder.deleteSync(recursive: true);
  }
}

class _Snapshot {
  _Snapshot(this._bytes);

  final Uint8List _bytes;
  var _at = 0;

  int _number() {
    var value = 0;
    for (var shift = 0; ; shift += 7) {
      final byte = _bytes[_at++];
      value |= (byte & 0x7F) << shift;
      if (byte < 0x80) return value;
    }
  }

  void _skipNumber() {
    while (_bytes[_at++] >= 0x80) {}
  }

  void _skipBytes(int count) => _at += count;

  String _text() {
    final length = _number();
    final text = utf8.decode(
      Uint8List.sublistView(_bytes, _at, _at + length),
      allowMalformed: true,
    );
    _at += length;
    return text;
  }

  /// The numbers of the classes of lists.
  final _lists = <int>{};

  Held count() {
    if (utf8.decode(Uint8List.sublistView(_bytes, 0, 8)) != 'dartheap') {
      throw const FormatException('this is no snapshot of the heap');
    }
    _at = 8;
    _number(); // flags
    _text(); // name
    for (var size = 0; size < 3; size++) {
      _number();
    }
    // The classes and the objects count from 1.
    final names = [''];
    for (final many = _number(); names.length <= many;) {
      names.add(_class(names.length));
    }

    final references = Uint32List(_number());
    final objects = _number();
    final classes = Uint32List(objects + 1);
    final firsts = Uint32List(objects + 2);
    var next = 0;
    for (var object = 1; object <= objects; object++) {
      classes[object] = _number();
      _skipNumber(); // size
      _skipData();
      firsts[object] = next;
      for (var left = _number(); left > 0; left--) {
        references[next++] = _number();
      }
    }
    firsts[objects + 1] = next;

    final all = <String, int>{};
    final inLists = <String, int>{};
    void countIn(Map<String, int> counts, int object) {
      final name = names[classes[object]];
      if (name != '') counts[name] = (counts[name] ?? 0) + 1;
    }

    final isHeld = Uint8List(objects + 1)..[1] = 1;
    final open = <int>[1];
    while (open.isNotEmpty) {
      final object = open.removeLast();
      countIn(all, object);
      final isList = _lists.contains(classes[object]);
      for (var at = firsts[object]; at < firsts[object + 1]; at++) {
        final other = references[at];
        if (other == 0) continue;
        if (isList) countIn(inLists, other);
        if (isHeld[other] == 1) continue;
        isHeld[other] = 1;
        open.add(other);
      }
    }
    return (all: all, inLists: inLists);
  }

  /// The name of the class with this [number], or nothing for one that does not count.
  String _class(int number) {
    _number(); // flags
    final name = _text();
    // Every list, set and map of Dart keeps what it holds in one of these.
    if (name == '_List') _lists.add(number);
    _text(); // library
    final library = _text(); // as an address
    final counts =
        name == '_Closure' ||
        library.contains(':') && !library.startsWith('dart:');
    _text();
    for (var left = _number(); left > 0; left--) {
      _number(); // flags
      _number(); // index
      _text();
      _text();
    }
    return counts ? name : '';
  }

  void _skipData() {
    switch (_number()) {
      case 0 || 1:
        break;
      case 2: // a bool
        _at++;
      case 3 || 7: // an int, or a length
        _skipNumber();
      case 4: // a double
        _at += 8;
      case 5: // a text of bytes, cut to a length
        _skipNumber();
        _skipBytes(_number());
      case 6: // the same with two bytes for each letter
        _skipNumber();
        _skipBytes(2 * _number());
      case 8: // a name
        _skipBytes(_number());
      case final kind:
        throw FormatException('a snapshot of the heap has no data $kind');
    }
  }
}
