/// One end of a selection that goes with a finger, and the letters that it stops at.
library;

import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

bool isMouse(PointerDeviceKind? kind) =>
    kind == PointerDeviceKind.mouse || kind == PointerDeviceKind.trackpad;

/// [selection] with each end in front of the letter that it stands in. What one sees as one letter, such as an
/// emoji, may be several signs in [text], and one dot for each of them in a password.
TextSelection wholeLetters(String text, TextSelection selection) {
  final letters = CharacterBoundary(text);
  // Null for the -1 of a text that had no caret yet.
  int whole(int offset) => letters.getLeadingTextBoundaryAt(offset) ?? offset;
  return selection.copyWith(
    baseOffset: whole(selection.baseOffset),
    extentOffset: whole(selection.extentOffset),
  );
}

/// A finger on a handle, one at a time. The end of the selection at that handle goes with it, letter by letter,
/// and past the other end, which stays.
///
/// It is a drag as soon as another letter is reached. Until then it may be a tap, which means something to the
/// text below, so the selection has not changed.
class HandleDrag {
  HandleDrag({
    required this.editable,
    required this.onStart,
    required this.onEnd,
  });

  final EditableTextState? Function() editable;

  /// The first letter is reached.
  final VoidCallback onStart;

  /// The finger has gone, after a drag that nothing has ended before.
  final VoidCallback onEnd;

  /// Whether the end goes with the finger now.
  bool get isDragging => _isDragging;
  var _isDragging = false;

  /// The press that may still be a tap.
  PointerDownEvent? _tap;
  Timer? _rest;

  /// Whether the finger still means this selection.
  var _isHeld = false;
  var _isStart = false;

  /// From the middle of the line at the end that is held to the finger.
  var _grip = Offset.zero;

  late final _pan = _HandlePan(debugOwner: this)
    ..dragStartBehavior = DragStartBehavior.down
    ..onStart = _hold
    ..onUpdate = _move
    ..onEnd = ((_) => _letGo())
    ..onCancel = _letGo;

  /// A finger goes down on a handle, and [mayBeTap] says whether [tapOf] is asked for it. False when another finger
  /// has a handle already.
  bool take(
    PointerDownEvent down, {
    required bool isStart,
    required bool mayBeTap,
  }) {
    if (!_pan.isFree) return false;
    _isStart = isStart;
    if (mayBeTap) {
      _tap = down;
      // A finger that rests on a handle is about to drag it.
      _rest = Timer(kLongPressTimeout, () => _tap = null);
    }
    _pan.addPointer(down);
    return true;
  }

  /// Where the finger went down that lets go with [up], if that was a tap.
  PointerDownEvent? tapOf(PointerUpEvent up) =>
      _tap?.pointer == up.pointer ? _tap : null;

  /// Another selection is there, or none. The finger does nothing more.
  void stop() {
    _isHeld = _isDragging = false;
    _noTap();
  }

  void dispose() {
    stop();
    _pan.dispose();
  }

  void _noTap() {
    _tap = null;
    _rest?.cancel();
    _rest = null;
  }

  /// The middle of the line at the end that is held, in the coordinates of the text.
  Offset _middleAtEnd(RenderEditable text, TextSelection selection) {
    final ends = text.getEndpointsForSelection(selection);
    final end = _isStart ? ends.first : ends.last;
    return end.point - Offset(0, text.preferredLineHeight / 2);
  }

  void _hold(DragStartDetails details) {
    final EditableTextState(:renderEditable, :textEditingValue) = editable()!;
    final TextEditingValue(:selection) = textEditingValue;
    if (!selection.isValid || selection.isCollapsed) return;
    _isHeld = true;
    _grip =
        details.globalPosition -
        renderEditable.localToGlobal(_middleAtEnd(renderEditable, selection));
  }

  void _move(DragUpdateDetails details) {
    if (!_isHeld) return;
    if (_tap case final down?
        when (details.globalPosition - down.position).distance > kTouchSlop) {
      _noTap();
    }
    final field = editable()!;
    final EditableTextState(renderEditable: text, textEditingValue: value) =
        field;
    final TextEditingValue(:selection) = value;
    final now = _middleAtEnd(text, selection);
    final to = text.globalToLocal(details.globalPosition - _grip);
    // It changes the line only after a whole one, because a finger that goes along a line goes up and down too.
    final isInLine = (to.dy - now.dy).abs() < text.preferredLineHeight;
    final found = text.getPositionForPoint(
      text.localToGlobal(Offset(to.dx, isInLine ? now.dy : to.dy)),
    );
    final (stays, goes) = _isStart
        ? (selection.end, selection.start)
        : (selection.start, selection.end);
    // The end that moves is the extent, which the field keeps in view.
    final next = wholeLetters(
      value.text,
      TextSelection(
        baseOffset: stays,
        extentOffset: found.offset,
        affinity: found.affinity,
      ),
    );
    // One letter at least stays selected, on whichever side of the end that stays.
    if (next.isCollapsed || next.extentOffset == goes) return;
    _isStart = next.extentOffset < next.baseOffset;
    _noTap();
    if (!_isDragging) {
      _isDragging = true;
      onStart();
    }
    field.userUpdateTextEditingValue(
      value.copyWith(selection: next),
      SelectionChangedCause.drag,
    );
  }

  void _letGo() {
    final wasDragging = _isDragging;
    stop();
    if (wasDragging) onEnd();
  }
}

/// Takes a handle as soon as a finger is on it, so that nothing below it gets the drag. One finger at a time.
class _HandlePan extends PanGestureRecognizer {
  _HandlePan({super.debugOwner});

  /// Whether no finger drags.
  var isFree = true;

  @override
  void addAllowedPointer(PointerDownEvent event) {
    super.addAllowedPointer(event);
    isFree = false;
    resolve(GestureDisposition.accepted);
  }

  @override
  void didStopTrackingLastPointer(int pointer) {
    super.didStopTrackingLastPointer(pointer);
    isFree = true;
  }
}
