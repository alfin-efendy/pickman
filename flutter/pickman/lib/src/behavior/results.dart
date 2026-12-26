import 'words.dart';

/// What a list says about the number of its rows, in the words of the application.
String resultsText(PmWords words, int count) => switch (count) {
  0 => words.noResults,
  1 => words.oneResult,
  _ => words.results.replaceAll('{count}', '$count'),
};
