import 'dart:convert';
import 'dart:io';

/// One file of `design/vectors/`. `flutter test` runs in the folder of the package.
Map<String, dynamic> readVectors(String name) =>
    jsonDecode(File('../../design/vectors/$name').readAsStringSync())
        as Map<String, dynamic>;

/// The cases of such a file.
List<Map<String, dynamic>> casesOf(Map<String, dynamic> file) =>
    (file['cases'] as List<dynamic>).cast<Map<String, dynamic>>();

/// A list of numbers in such a file, which JSON writes with or without a point.
List<double> numbers(Object? list) => [
  for (final value in list! as List<dynamic>) (value as num).toDouble(),
];
