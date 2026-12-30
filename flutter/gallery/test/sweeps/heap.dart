// How many objects of each class are held in memory. A listener that is left behind is in no tree and in no
// list that a test may read, but the closure of it is here.

import 'dart:convert';
import 'dart:developer';
import 'dart:io';
import 'dart:typed_data';

/// The objects that something still holds, counted by the name of their class: every closure, which is
/// called `_Closure`, and what has a class in a package. What Dart and the engine keep for themselves grows
/// with each frame and is left out.
///
/// Dart writes all of its memory into a file, in the format of runtime/vm/service/heap_snapshot.md. That
/// holds what is only waiting to be collected too, so what counts is found from the root.
Map<String, int> objectsHeld() {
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

  Map<String, int> count() {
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
    final names = ['', for (var left = _number(); left > 0; left--) _class()];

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

    final held = <String, int>{};
    final isHeld = Uint8List(objects + 1)..[1] = 1;
    final open = <int>[1];
    while (open.isNotEmpty) {
      final object = open.removeLast();
      if (names[classes[object]] case final name when name != '') {
        held[name] = (held[name] ?? 0) + 1;
      }
      for (var at = firsts[object]; at < firsts[object + 1]; at++) {
        final other = references[at];
        if (other == 0 || isHeld[other] == 1) continue;
        isHeld[other] = 1;
        open.add(other);
      }
    }
    return held;
  }

  /// The name of a class, or nothing for one that does not count.
  String _class() {
    _number(); // flags
    final name = _text();
    _text(); // library
    final library = _text(); // as an address
    final counts = name == '_Closure' || library.startsWith('package:');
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
