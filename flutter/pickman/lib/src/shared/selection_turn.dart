/// What a press, a wish of a screen reader and an answer of the clipboard belong to.
library;

/// The selection of a text that stands there now, in the stretch of time in which the user may change that text.
/// Whatever takes a while keeps [now] or [stay] from its beginning, and does nothing once another one is there.
/// That a text looks the same again, or that the field has the focus again, does not bring an old one back.
class SelectionTurns {
  var _stay = Object();
  var _now = Object();

  /// This selection of this text. Something that acts on it uses it up.
  Object get now => _now;

  /// This text of the application, and the focus and the right to change it. What the user types or selects
  /// goes on in the same one.
  Object get stay => _stay;

  /// Another selection is there, another text, or something has acted.
  void next() => _now = Object();

  /// The focus has gone, the field may do something else than before, or the application has set another text.
  void leave() {
    _stay = Object();
    next();
  }
}
