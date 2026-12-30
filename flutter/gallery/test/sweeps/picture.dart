// The picture of one example: what `bun run pictures flutter` makes and compares.

import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman_gallery/pages.dart';

import '../cases/contract.dart';
import '../cases/stage.dart';
import 'alone.dart';

/// Pictures [example] alone in its window after its steps, in PNG. One that moves for ever is pictured
/// at the start of its movement, any other when all its motion has ended.
Future<Uint8List> pictureOf(
  WidgetTester tester,
  GalleryExample example, {
  CaseContract? contract,
  PmMode mode = PmMode.light,
  double scale = 1,
}) async {
  // A test draws a shadow without its blur, unless it is told otherwise.
  final without = debugDisableShadows;
  debugDisableShadows = false;
  try {
    final alone = await Alone.show(
      tester,
      example,
      contract: contract,
      mode: mode,
      scale: scale,
    );
    await alone.takeSteps();
    await _hideCarets(tester);
    final broken = tester.takeException();
    if (broken != null) {
      throw StateError('the example ${example.name} breaks down: $broken');
    }
    final picture = await _picture(tester, scale);
    await alone.end();
    return picture;
  } on StepFault catch (fault) {
    throw StateError(
      'the example ${example.name} cannot be pictured: ${fault.reason}',
    );
  } finally {
    debugDisableShadows = without;
  }
}

/// Draws the page once more without the caret of any text field.
Future<void> _hideCarets(WidgetTester tester) async {
  void visit(RenderObject object) {
    if (object is RenderEditable) {
      object
        ..showCursor = ValueNotifier(false)
        // The kit draws its caret beside it, and hears of none that is exchanged.
        ..markNeedsPaint();
    }
    object.visitChildren(visit);
  }

  visit(tester.binding.renderViews.single);
  await tester.pump();
}

/// The whole window, [scale] pixels for each of its own.
Future<Uint8List> _picture(WidgetTester tester, double scale) async {
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byType(RepaintBoundary).first,
  );
  final picture = await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: scale);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return bytes!.buffer.asUint8List();
  });
  return picture!;
}
