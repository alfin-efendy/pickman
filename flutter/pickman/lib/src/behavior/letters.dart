import 'letters_table.dart';

/// The text in lower case and without the accents of Latin letters, as two texts are compared.
String fold(String text) {
  final folded = StringBuffer();
  for (final rune in text.runes) {
    // An accent that stands behind its letter, in a text that is already decomposed.
    if (rune >= 0x0300 && rune <= 0x036f) continue;
    final letter = String.fromCharCode(rune);
    folded.write((letters[letter] ?? letter).toLowerCase());
  }
  return folded.toString();
}
