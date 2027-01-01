// The cyclomatic complexity of every function in the Dart files that its input names, one to a line,
// counted by the parts of dart_code_linter. The reports of that tool keep one function to a name in a
// file, so a getter would hide behind its setter: this gives each function a line of its own, as JSON.
// It runs with the packages of a Flutter package that has the tool, and reads each file by itself.

// ignore_for_file: depend_on_referenced_packages, implementation_imports

import 'dart:convert';
import 'dart:io';

import 'package:analyzer/dart/analysis/utilities.dart';
import 'package:dart_code_linter/src/analyzers/lint_analyzer/metrics/metrics_list/cyclomatic_complexity/cyclomatic_complexity_flow_visitor.dart';
import 'package:dart_code_linter/src/analyzers/lint_analyzer/metrics/scope_visitor.dart';
import 'package:dart_code_linter/src/utils/suppression.dart';

void main() {
  final functions = <Map<String, Object>>[];
  while (true) {
    final path = stdin.readLineSync(encoding: utf8);
    if (path == null) break;
    // It throws for a file that cannot be parsed, so that nothing is passed unread.
    final parsed = parseString(
      content: File(path).readAsStringSync(),
      path: path,
    );
    final marks = Suppression(
      parsed.content,
      parsed.lineInfo,
      supportsTypeLintIgnore: true,
    );
    final scopes = ScopeVisitor();
    parsed.unit.visitChildren(scopes);
    for (final function in scopes.functions) {
      final declaration = function.declaration;
      final line = parsed.lineInfo
          .getLocation(declaration.firstTokenAfterCommentAndMetadata.offset)
          .lineNumber;
      if (marks.isSuppressedAt('cyclomatic-complexity', line)) continue;
      final flow = CyclomaticComplexityFlowVisitor();
      declaration.visitChildren(flow);
      functions.add({
        'path': path,
        'line': line,
        'name': function.fullName,
        'complexity': flow.complexityEntities.length + 1,
      });
    }
  }
  stdout.writeln(jsonEncode({'functions': functions}));
}
