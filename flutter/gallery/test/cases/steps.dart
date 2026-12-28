// The eight steps of a case, as a user or the application carries them out.

import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'contract.dart';
import 'scene.dart';
import 'stage.dart';
import 'strike.dart';

class Steps {
  Steps(this.stage, {required this.contract, required this.set});

  final Stage stage;
  final CaseContract contract;

  /// Changes options of the component, as the application does.
  final void Function(Json options) set;

  WidgetTester get _tester => stage.tester;

  /// The mouse, once a step has moved it.
  TestGesture? _mouse;

  /// The finger that stays down.
  TestGesture? _finger;

  /// Carries out one step and draws what it changed, but lets no time go on after it. With [keep], the
  /// finger of a `hold` stays down until [end].
  Future<void> take(Json step, {bool keep = false}) async {
    final MapEntry(key: kind, value: what) = step.entries.single;
    try {
      switch (kind) {
        case 'focus':
          await _focus(what! as String);
        case 'press':
          await _press(what! as String, Duration.zero);
        case 'hold':
          final Json(:part, :ms) = what! as Json;
          await _press(part, ms, keep: keep);
        case 'hover':
          await _hover(what! as String);
        case 'key':
          await _key(what! as String);
        case 'type':
          for (final letter in (what! as String).characters) {
            await _type(letter);
            await stage.draw();
          }
        case 'set':
          set(what! as Json);
        case 'wait':
          await stage.wait(_milliseconds(what! as num));
        default:
          throw const StepFault('the runner does not know this step');
      }
    } on StepFault catch (fault) {
      throw StepFault('step $step: ${fault.reason}');
    }
    await stage.draw();
  }

  /// Lets go of what the steps hold. The case is over.
  Future<void> end() async {
    // Not a press: what it would do comes too late for anyone.
    await _finger?.cancel();
    await _mouse?.removePointer();
  }

  Future<void> _focus(String part) async {
    final node = focusOf(await stage.reach(part), contract);
    if (node == null) throw StepFault('$part cannot take the focus');
    // A key that does nothing, because the focus line shows only after one.
    await _tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
    node.requestFocus();
    await stage.draw();
    // What stood around the part may keep the focus when the part goes.
    if (focused != node || partCalled(part) == null) {
      throw StepFault('$part did not take the focus');
    }
  }

  Future<void> _press(String part, Duration time, {bool keep = false}) async {
    final at = strikeOf(await stage.reach(part), contract, _tester);
    final finger = await _tester.startGesture(at);
    await stage.draw();
    if (time > Duration.zero) await stage.wait(time);
    if (keep) {
      _finger = finger;
    } else {
      await finger.up();
    }
  }

  Future<void> _hover(String part) async {
    final at = strikeOf(await stage.reach(part), contract, _tester);
    var mouse = _mouse;
    if (mouse == null) {
      mouse = await _tester.createGesture(kind: PointerDeviceKind.mouse);
      _mouse = mouse;
      await mouse.addPointer(location: Offset.zero);
    }
    await mouse.moveTo(at);
  }

  Future<void> _key(String name) async {
    final [...modifiers, key] = name.split(RegExp(r'\+(?=.)'));
    final held = [for (final modifier in modifiers) _modifier(modifier)];
    for (final modifier in held) {
      await _tester.sendKeyDownEvent(modifier);
    }
    final letter = key == 'Space' ? ' ' : key;
    final writes = letter.characters.length == 1 && held.isEmpty;
    final handled = await _tester.sendKeyEvent(
      _keyCalled(key),
      character: writes ? letter : null,
    );
    for (final modifier in held.reversed) {
      await _tester.sendKeyUpEvent(modifier);
    }
    if (handled) return;
    // What no widget takes goes on to the text field, through the keyboard of the system.
    if (writes) _write(letter);
    if (key == 'Enter') {
      switch (_field?.widget) {
        case EditableText(maxLines: 1, :final textInputAction):
          await _tester.testTextInput.receiveAction(
            textInputAction ?? TextInputAction.done,
          );
        case EditableText():
          _write('\n');
        case null:
      }
    }
  }

  /// A letter goes to the text field that has the focus, as from the keyboard of a phone. Without
  /// one it is a key.
  Future<void> _type(String letter) async {
    if (_field != null) return _write(letter);
    await _tester.sendKeyEvent(_keyCalled(letter), character: letter);
  }

  EditableTextState? get _field =>
      focused?.context?.findAncestorStateOfType<EditableTextState>();

  /// Puts a text where the caret is, or in place of what is selected.
  void _write(String text) {
    final field = _field;
    if (field == null || !_tester.testTextInput.hasAnyClients) return;
    final value = field.textEditingValue;
    final selection = value.selection.isValid
        ? value.selection
        : TextSelection.collapsed(offset: value.text.length);
    _tester.testTextInput.updateEditingValue(
      TextEditingValue(
        text: value.text.replaceRange(selection.start, selection.end, text),
        selection: TextSelection.collapsed(
          offset: selection.start + text.length,
        ),
      ),
    );
  }
}

extension on Json {
  String get part => this['part']! as String;
  Duration get ms => _milliseconds(this['ms']! as num);
}

Duration _milliseconds(num ms) => Duration(microseconds: (ms * 1000).round());

LogicalKeyboardKey _modifier(String name) => switch (name) {
  'Shift' => LogicalKeyboardKey.shiftLeft,
  'Control' => LogicalKeyboardKey.controlLeft,
  'Alt' => LogicalKeyboardKey.altLeft,
  'Meta' => LogicalKeyboardKey.metaLeft,
  _ => throw StepFault('there is no key $name to hold'),
};

/// The key that the web calls this. Flutter writes "Arrow Down" for `ArrowDown`, and a letter in
/// capitals.
LogicalKeyboardKey _keyCalled(String name) => switch (name) {
  'Space' || ' ' => LogicalKeyboardKey.space,
  _ => LogicalKeyboardKey.knownLogicalKeys.firstWhere(
    (key) =>
        key.keyLabel.replaceAll(' ', '') ==
        (name.length == 1 ? name.toUpperCase() : name),
    orElse: () => throw StepFault('no keyboard has a key $name'),
  ),
};
