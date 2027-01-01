// The words of the kit for a list that filters, such as that of a Combobox. Only tests use them until one is built.
// ignore_for_file: unused-files

import 'words.dart';

// For the components with a list that filters, which are to come.
// ignore: unused-code
/// What a list says about the number of its rows, in the words of the application.
String resultsText(PmWords words, int count) => switch (count) {
  0 => words.noResults,
  1 => words.oneResult,
  _ => words.results.replaceAll('{count}', '$count'),
};
