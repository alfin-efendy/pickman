// What the cases of design/components/field.json cannot say.

import 'dart:ui' show Tristate;

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';
import '../shared/text_stage.dart';

final field = find.byType(PmField);
final caret = find.byType(EditableText);

const hint = 'Shown to the agent.';
const fault = 'Enter a name.';
const ms100 = Duration(milliseconds: 100);

const items = [
  PmRadioGroupItem(value: 'a', label: 'One'),
  PmRadioGroupItem(value: 'b', label: 'Two'),
];
const toggles = [
  PmToggleGroupItem(value: 'a', label: 'One'),
  PmToggleGroupItem(value: 'b', label: 'Two'),
];

/// Every control of the kit that stands in a Field, by its name.
Map<String, Widget> controls({
  ValueChanged<Object>? onChange,
  FocusNode? focusNode,
}) => {
  'Input': PmInput(value: 'x', focusNode: focusNode),
  'Textarea': PmTextarea(value: 'x', focusNode: focusNode),
  'Input Group': PmInputGroup(
    input: PmInput(value: 'x', focusNode: focusNode),
    startButtons: const [PmButton(label: 'Before', size: PmButtonSize.sm)],
  ),
  'Radio Group': PmRadioGroup(
    items: items,
    value: 'b',
    onValueChange: onChange,
    focusNode: focusNode,
  ),
  'Toggle Group': PmToggleGroup(
    items: toggles,
    value: 'b',
    onValueChange: onChange,
    focusNode: focusNode,
  ),
  'Checkbox': PmCheckbox(
    label: 'Own',
    onCheckedChange: onChange,
    focusNode: focusNode,
  ),
  'Switch': PmSwitch(
    label: 'Own',
    onCheckedChange: onChange,
    focusNode: focusNode,
  ),
  'Toggle': PmToggle(
    label: 'Own',
    pressed: true,
    onPressedChange: onChange,
    focusNode: focusNode,
  ),
  'Button': PmButton(
    label: 'Own',
    onPress: () => onChange?.call('pressed'),
    focusNode: focusNode,
  ),
};

/// The controls that take the label of the Field as their name.
const named = {
  'Input',
  'Textarea',
  'Input Group',
  'Radio Group',
  'Toggle Group',
};

Widget show(
  Widget child, {
  double? width = 400,
  bool reduced = false,
  TextDirection direction = TextDirection.ltr,
}) => page(
  width == null ? child : SizedBox(width: width, child: child),
  reduced: reduced,
  direction: direction,
);

Widget nameField({
  String? description = hint,
  String? error,
  String value = 'x',
  FocusNode? focusNode,
  Widget? control,
  bool disabled = false,
}) => PmField(
  label: 'Name',
  description: description,
  error: error,
  disabled: disabled,
  control: control ?? PmInput(value: value, focusNode: focusNode),
);

/// What a text is drawn with: every opacity around it, and how far it is from the place that it has.
({double opacity, double y}) drawnAt(WidgetTester tester, Finder text) {
  final box = tester.renderObject<RenderBox>(text);
  var opacity = 1.0;
  var y = 0.0;
  for (RenderObject? at = box; at != null; at = at.parent) {
    if (at is RenderOpacity) opacity *= at.opacity;
    if (at is RenderTransform) {
      final matrix = Matrix4.identity();
      at.applyPaintTransform(at.child!, matrix);
      y += matrix.getTranslation().y;
    }
  }
  return (opacity: opacity, y: y);
}

/// Takes down what is announced by itself, frame by frame, as a screen reader does: a text with the role
/// status that was not there, or that is another one. A phone has to say the same.
class Ear extends PhoneEar {
  Ear(super.tester);

  final _heard = <String>[];
  var _status = <int, String>{};

  List<String> get heard {
    expect(android, _heard, reason: 'what Android says');
    expect(ios, _heard, reason: 'what iOS says');
    return _heard;
  }

  @override
  void listen() {
    super.listen();
    final status = {
      for (final node in allAnnounced(tester))
        if (node.getSemanticsData() case final data
            when data.role == SemanticsRole.status)
          node.id: data.label,
    };
    _heard.addAll([
      for (final MapEntry(:key, :value) in status.entries)
        if (_status[key] != value) value,
      for (final one in tester.takeAnnouncements()) one.message,
    ]);
    _status = status;
  }
}

/// A control that becomes another one by itself, without the Field around it.
class Turning extends StatefulWidget {
  const Turning(this.controls, {super.key});

  final List<Widget> controls;

  @override
  State<Turning> createState() => TurningState();
}

class TurningState extends State<Turning> {
  var _at = 0;

  void turn(int at) => setState(() => _at = at);

  @override
  Widget build(BuildContext context) => widget.controls[_at];
}

void main() {
  group('its control', () {
    for (final name in controls().keys) {
      final isNamed = named.contains(name);
      testWidgets(
        '$name has ${isNamed ? 'the label of the Field' : 'its own label'}',
        (tester) async {
          final semantics = tester.ensureSemantics();
          await tester.pumpWidget(
            show(
              PmField(
                label: 'Theme',
                description: hint,
                required: true,
                control: controls()[name]!,
              ),
            ),
          );
          final data = announcedAs(tester, isNamed ? 'Theme' : 'Own');
          expect(data.hint, hint);
          expect(data.flagsCollection.isRequired, Tristate.isTrue);
          // The label is said once: by the control, or by itself where the control has another name.
          expect(allAnnouncedAs(tester, 'Theme'), hasLength(1));
          expect(announcedAs(tester, 'Theme').hint, isNamed ? hint : '');
          // The description is said with the control only, and there is no star.
          expect(allAnnouncedAs(tester, hint), isEmpty);
          expect(find.textContaining('*'), findsNothing);
          semantics.dispose();
        },
      );
    }

    testWidgets('may become one with another name, in the same frame', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final turning = GlobalKey<TurningState>();
      final all = controls();
      await tester.pumpWidget(
        show(
          nameField(
            control: Turning([
              all['Input']!,
              all['Switch']!,
              all['Radio Group']!,
            ], key: turning),
          ),
        ),
      );
      expect(announcedAs(tester, 'Name').hint, hint);
      turning.currentState!.turn(1);
      await tester.pump();
      expect(announcedAs(tester, 'Name').hint, '');
      expect(announcedAs(tester, 'Own').hint, hint);
      turning.currentState!.turn(2);
      await tester.pump();
      expect(allAnnouncedAs(tester, 'Name').single.hint, hint);
      semantics.dispose();
    });

    testWidgets('may become another one in a box that keeps its size', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final turning = GlobalKey<TurningState>();
      final all = controls();
      const box = ValueKey('box');
      await tester.pumpWidget(
        show(
          nameField(
            control: SizedBox(
              key: box,
              width: 300,
              height: 200,
              child: Center(
                child: Turning([
                  all['Switch']!,
                  all['Radio Group']!,
                ], key: turning),
              ),
            ),
          ),
        ),
      );
      double gap() =>
          tester.getTopLeft(find.byKey(box)).dy -
          tester.getBottomLeft(find.text('Name')).dy;
      expect(gap(), 6);
      expect(announcedAs(tester, 'Name').hint, '');
      for (final (at, room, said) in [(1, 12.0, hint), (0, 6.0, '')]) {
        turning.currentState!.turn(at);
        await tester.pump();
        expect(gap(), room);
        expect(allAnnouncedAs(tester, 'Name').single.hint, said);
      }
      semantics.dispose();
    });

    for (final name in ['Switch', 'Toggle', 'Toggle Group']) {
      testWidgets('$name is invalid and looks as before', (tester) async {
        final semantics = tester.ensureSemantics();
        final control = controls()[name]!;
        final found = find.byType(control.runtimeType);
        await tester.pumpWidget(show(nameField(control: control)));
        final before = drawnBy(found);
        await tester.pumpWidget(
          show(nameField(control: control, error: fault)),
        );
        for (var frame = 0; frame < 30; frame++) {
          expect(drawnBy(found), before);
          await tester.pump(ms16);
        }
        expect(before, isNotEmpty);
        final data = announcedAs(tester, named.contains(name) ? 'Name' : 'Own');
        expect(data.validationResult, SemanticsValidationResult.invalid);
        expect(data.hint, fault);
        semantics.dispose();
      });
    }
  });

  group('its label', () {
    for (final (name, focused, changes) in <(String, String, Object?)>[
      ('Input', 'Name', null),
      ('Textarea', 'Name', null),
      ('Input Group', 'Name', null),
      ('Radio Group', 'Two', null),
      ('Toggle Group', 'Two', null),
      ('Checkbox', 'Own', true),
      ('Switch', 'Own', true),
      ('Toggle', 'Own', null),
      ('Button', 'Own', null),
    ]) {
      testWidgets('leads to a $name', (tester) async {
        final semantics = tester.ensureSemantics();
        final told = <Object>[];
        await tester.pumpWidget(
          show(nameField(control: controls(onChange: told.add)[name])),
        );
        // Out of the press area of a control that is low.
        final corner = tester.getTopLeft(find.text('Name'));
        await tester.tapAt(corner + const Offset(2, 2));
        await tester.pump();
        expect(focusedLabel(tester), focused);
        expect(told, [?changes]);
        semantics.dispose();
      });
    }

    for (final name in ['Input', 'Switch', 'Toggle Group']) {
      testWidgets('leads to a $name only when the press ends on it', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        final told = <Object>[];
        Widget at(double y, {TextDirection direction = TextDirection.ltr}) =>
            show(
              Padding(
                padding: EdgeInsets.only(top: y),
                child: nameField(control: controls(onChange: told.add)[name]),
              ),
              direction: direction,
            );
        final text = find.text('Name');
        Future<void> press(Offset from, Offset to, {Widget? then}) async {
          final finger = await tester.startGesture(from);
          await finger.moveTo(to);
          if (then != null) await tester.pumpWidget(then);
          await finger.up();
          await tester.pump();
        }

        for (final direction in TextDirection.values) {
          await tester.pumpWidget(at(0, direction: direction));
          final place = tester.getRect(text);
          for (final (edge, out) in [
            (place.centerLeft, const Offset(-1, 0)),
            (place.centerRight, const Offset(1, 0)),
            (place.topCenter, const Offset(0, -1)),
          ]) {
            await press(edge - out * 2, edge + out * 3);
            expect(focusedLabel(tester), isNull, reason: '$direction $out');
            expect(told, isEmpty);
          }
        }
        // Nor when it has gone away from under the finger.
        await tester.pumpWidget(at(0));
        final place = tester.getRect(text);
        await press(place.center, place.center, then: at(100));
        expect(focusedLabel(tester), isNull);
        expect(told, isEmpty);

        await tester.pumpWidget(at(0));
        await press(
          place.topLeft + const Offset(2, 2),
          place.topLeft + const Offset(9, 4),
        );
        expect(focusedLabel(tester), isNotNull);
        expect(told, hasLength(name == 'Switch' ? 1 : 0));
        semantics.dispose();
      });
    }

    testWidgets('leads to nothing where nothing can have the focus', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final told = <Object>[];
      for (final MapEntry(key: name, value: control) in controls(
        onChange: told.add,
      ).entries) {
        await tester.pumpWidget(
          show(nameField(disabled: true, control: control)),
        );
        await tester.tap(find.text('Name'));
        await tester.pump();
        expect(focusedLabel(tester), isNull, reason: name);
      }
      await tester.pumpWidget(
        show(
          nameField(
            control: PmSwitch(
              label: 'Own',
              disabled: true,
              onCheckedChange: told.add,
            ),
          ),
        ),
      );
      await tester.tap(find.text('Name'));
      await tester.pump();
      expect(focusedLabel(tester), isNull);
      expect(told, isEmpty);
      semantics.dispose();
    });

    for (final (name, focused, changes) in <(String, String, Object?)>[
      ('Input', 'Name', null),
      ('Textarea', 'Name', null),
      ('Input Group', 'Name', null),
      ('Radio Group', 'Two', null),
      ('Toggle Group', 'Two', null),
      ('Checkbox', 'Own', true),
      ('Switch', 'Own', true),
      ('Toggle', 'Own', null),
      ('Button', 'Own', null),
    ]) {
      for (final (way, wrap, skips)
          in <(String, Widget Function(Widget), bool)>[
            ('with a focus node that Tab skips', (child) => child, true),
            (
              'below something that Tab skips',
              (child) => ExcludeFocusTraversal(child: child),
              false,
            ),
          ]) {
        testWidgets('leads to a $name $way', (tester) async {
          final semantics = tester.ensureSemantics();
          final focus = FocusNode(skipTraversal: skips);
          addTearDown(focus.dispose);
          final told = <Object>[];
          await tester.pumpWidget(
            show(
              nameField(
                control: wrap(
                  controls(onChange: told.add, focusNode: focus)[name]!,
                ),
              ),
            ),
          );
          final corner = tester.getTopLeft(find.text('Name'));
          await tester.tapAt(corner + const Offset(2, 2));
          await tester.pump();
          expect(focusedLabel(tester), focused);
          expect(told, [?changes]);
          semantics.dispose();
        });
      }
    }

    testWidgets('leads to the control that stands there now', (tester) async {
      final nodes = [FocusNode(), FocusNode()];
      addTearDown(() {
        for (final node in nodes) {
          node.dispose();
        }
      });
      for (final (key, node) in [
        ('one', nodes[0]),
        ('one', nodes[1]),
        ('two', nodes[0]),
      ]) {
        await tester.pumpWidget(
          show(
            nameField(
              control: PmInput(key: ValueKey(key), value: 'x', focusNode: node),
            ),
          ),
        );
        FocusManager.instance.primaryFocus?.unfocus();
        await tester.pump();
        await tester.tap(find.text('Name'));
        await tester.pump();
        expect(node.hasFocus, isTrue);
      }
    });

    testWidgets('leaves the focus where it is, for a mouse too', (
      tester,
    ) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await tester.pumpWidget(show(nameField(focusNode: focus)));
      focus.requestFocus();
      await tester.pump();
      final told = <bool>[];
      focus.addListener(() => told.add(focus.hasFocus));
      for (final kind in [PointerDeviceKind.touch, PointerDeviceKind.mouse]) {
        await tester.tap(find.text('Name'), kind: kind);
        await tester.pump();
        expect(focus.hasFocus, isTrue);
      }
      expect(told, isEmpty);
    }, variant: TargetPlatformVariant.all());

    testWidgets('leads to the Field of its own of two', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        show(
          const Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              PmField(label: 'One', control: PmInput()),
              PmField(label: 'Two', control: PmInput()),
            ],
          ),
        ),
      );
      for (final label in ['Two', 'One']) {
        await tester.tap(find.text(label));
        await tester.pump();
        expect(focusedLabel(tester), label);
      }
      semantics.dispose();
    });

    testWidgets('leaves a small control its press area', (tester) async {
      final told = <bool>[];
      await tester.pumpWidget(
        show(
          nameField(
            control: PmSwitch(label: 'Own', onCheckedChange: told.add),
          ),
        ),
      );
      // Above it the label takes the press, and gives it on.
      final middle = tester.getCenter(find.byType(PmSwitch));
      for (var y = -23.5; y <= 23.5; y++) {
        told.clear();
        await tester.tapAt(middle + Offset(-20, y));
        await tester.pump();
        expect(told, [true], reason: 'a press $y below its middle');
      }
    });
  });

  group('an error', () {
    testWidgets('enters from 4 above, and the description is back at once', (
      tester,
    ) async {
      await tester.pumpWidget(show(nameField()));
      final place = tester.getTopLeft(find.text(hint));
      await tester.pumpWidget(show(nameField(error: fault)));
      expect(find.text(hint), findsNothing);
      expect(drawnAt(tester, find.text(fault)), (opacity: 0.0, y: -4.0));
      final PmCubic(:x1, :y1, :x2, :y2) = PmMotion.base.curveOut;
      await tester.pump(ms100);
      final half = drawnAt(tester, find.text(fault));
      final share = Cubic(x1, y1, x2, y2).transform(0.5);
      expect(half.opacity, closeTo(share, 0.01));
      expect(half.y, closeTo(-4 * (1 - share), 0.02));
      await tester.pump(ms100);
      expect(drawnAt(tester, find.text(fault)), (opacity: 1.0, y: 0.0));
      expect(tester.getTopLeft(find.text(fault)), place);

      await tester.pumpWidget(show(nameField()));
      expect(find.text(fault), findsNothing);
      expect(drawnAt(tester, find.text(hint)), (opacity: 1.0, y: 0.0));
      expect(tester.getTopLeft(find.text(hint)), place);
    });

    testWidgets('fades only, with reduced motion', (tester) async {
      await tester.pumpWidget(show(nameField(), reduced: true));
      await tester.pumpWidget(show(nameField(error: fault), reduced: true));
      expect(drawnAt(tester, find.text(fault)), (opacity: 0.0, y: 0.0));
      await tester.pump(ms100);
      final (:opacity, :y) = drawnAt(tester, find.text(fault));
      expect(opacity, inExclusiveRange(0.5, 1));
      expect(y, 0);
      await tester.pump(ms100);
      expect(drawnAt(tester, find.text(fault)).opacity, 1);
    });

    testWidgets('moves as the setting is when it appears', (tester) async {
      for (final (before, now, start) in [
        (true, false, -4.0),
        (false, true, 0.0),
      ]) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(show(nameField(), reduced: before));
        await tester.pumpWidget(show(nameField(error: fault), reduced: now));
        expect(drawnAt(tester, find.text(fault)), (opacity: 0.0, y: start));
        await tester.pump(ms100);
        final (:opacity, :y) = drawnAt(tester, find.text(fault));
        expect(opacity, inExclusiveRange(0.5, 1));
        expect(y, now ? 0 : inExclusiveRange(-4, 0));
        await tester.pump(ms100);
        expect(drawnAt(tester, find.text(fault)), (opacity: 1.0, y: 0.0));
      }
      // One that is on its way stops moving, and goes on fading.
      await tester.pumpWidget(show(nameField()));
      await tester.pumpWidget(show(nameField(error: fault)));
      await tester.pump(ms100);
      await tester.pumpWidget(show(nameField(error: fault), reduced: true));
      final (:opacity, :y) = drawnAt(tester, find.text(fault));
      expect(opacity, inExclusiveRange(0.5, 1));
      expect(y, 0);
    });

    testWidgets('that is there from the start stands still, as does another '
        'text of it', (tester) async {
      await tester.pumpWidget(show(nameField(error: fault)));
      for (var frame = 0; frame < 15; frame++) {
        expect(drawnAt(tester, find.text(fault)), (opacity: 1.0, y: 0.0));
        await tester.pump(ms16);
      }
      await tester.pumpWidget(show(nameField(error: 'Too long.')));
      for (var frame = 0; frame < 15; frame++) {
        expect(drawnAt(tester, find.text('Too long.')), (opacity: 1.0, y: 0.0));
        await tester.pump(ms16);
      }
    });

    testWidgets('goes on entering with another text, and enters again when it '
        'comes back', (tester) async {
      await tester.pumpWidget(show(nameField()));
      await tester.pumpWidget(show(nameField(error: fault)));
      await tester.pump(ms100);
      final half = drawnAt(tester, find.text(fault));
      await tester.pumpWidget(show(nameField(error: 'Too long.')));
      expect(drawnAt(tester, find.text('Too long.')), half);
      await tester.pumpWidget(show(nameField()));
      await tester.pumpWidget(show(nameField(error: fault)));
      expect(drawnAt(tester, find.text(fault)), (opacity: 0.0, y: -4.0));
      await tester.pump(ms100);
      expect(drawnAt(tester, find.text(fault)), half);
      await tester.pumpAndSettle();
      expect(drawnAt(tester, find.text(fault)), (opacity: 1.0, y: 0.0));
    });

    testWidgets('may enter while its Field goes', (tester) async {
      await tester.pumpWidget(show(nameField()));
      await tester.pumpWidget(show(nameField(error: fault)));
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(ms100);
      expect(tester.takeException(), isNull);
    });

    testWidgets('without a letter is none, and neither is such a description', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(show(nameField(error: '')));
      expect(find.text(hint), findsOneWidget);
      final data = announcedAs(tester, 'Name');
      expect(data.validationResult, SemanticsValidationResult.none);
      expect(data.hint, hint);
      await tester.pumpWidget(show(nameField(description: '', error: '')));
      final height = tester.getSize(field).height;
      expect(announcedAs(tester, 'Name').hint, '');
      await tester.pumpWidget(show(nameField(description: null)));
      expect(tester.getSize(field).height, height);
      semantics.dispose();
    });
  });

  group('a screen reader', () {
    testWidgets('hears an error by itself, once each time that it comes', (
      tester,
    ) async {
      final ear = Ear(tester);
      await ear.show(show(nameField()));
      await ear.show(show(nameField(error: fault)));
      await ear.pass();
      expect(ear.heard, [fault]);
      // What stays is not said again.
      await ear.show(show(nameField(error: fault, value: 'xy')));
      await ear.pass();
      expect(ear.heard, [fault]);
      await ear.show(show(nameField(error: 'Too long.')));
      await ear.pass();
      expect(ear.heard, [fault, 'Too long.']);
      await ear.show(show(nameField()));
      await ear.show(show(nameField(error: 'Too long.')));
      await ear.pass();
      expect(ear.heard, [fault, 'Too long.', 'Too long.']);
      expect(
        [
          for (final node in allAnnounced(tester))
            if (node.getSemanticsData() case final data
                when data.role == SemanticsRole.status)
              data.label,
        ],
        ['Too long.'],
      );
      ear.dispose();
    });

    testWidgets('gets an error only once it is known who says it', (
      tester,
    ) async {
      final ear = Ear(tester);
      await ear.show(show(nameField()));
      await ear.show(show(nameField(error: fault)));
      // Android says a text only in the frame in which that is new to it.
      expect(allAnnouncedAs(tester, fault), isEmpty);
      await ear.pass(frames: 1);
      final data = allAnnouncedAs(tester, fault).single;
      expect(data.role, SemanticsRole.status);
      expect(data.flagsCollection.isLiveRegion, isTrue);
      ear.dispose();
    });

    testWidgets('hears a description never by itself', (tester) async {
      final ear = Ear(tester);
      await ear.show(show(nameField()));
      await ear.show(show(nameField(description: 'Another one.')));
      await ear.pass();
      await ear.show(show(nameField(error: fault)));
      await ear.pass();
      await ear.show(show(nameField(description: 'A third one.')));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets('hears nothing by itself of one that is there at the start', (
      tester,
    ) async {
      final ear = Ear(tester);
      await ear.show(show(nameField(error: fault)));
      await ear.pass();
      expect(ear.heard, isEmpty);
      await ear.show(show(nameField(error: 'Too long.')));
      await ear.pass();
      expect(ear.heard, ['Too long.']);
      ear.dispose();
    });

    testWidgets('hears it by itself when the control had the focus before', (
      tester,
    ) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await ear.show(show(nameField(focusNode: focus)));
      focus.requestFocus();
      await ear.pass(frames: 2);
      await ear.show(show(nameField(focusNode: focus, error: fault)));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    for (final (name, isInGroup) in [
      ('an Input', false),
      ('an Input Group whose Button had it', true),
    ]) {
      for (final (moment, move) in <(String, void Function(FocusNode))>[
        ('before it', (focus) => focus.requestFocus()),
        (
          'behind it',
          (focus) => WidgetsBinding.instance.addPostFrameCallback(
            (_) => focus.requestFocus(),
          ),
        ),
      ]) {
        testWidgets(
          'hears it with the control only when the focus comes to $name in the '
          'same moment, $moment',
          (tester) async {
            final ear = Ear(tester);
            final focus = FocusNode();
            final other = FocusNode();
            addTearDown(focus.dispose);
            addTearDown(other.dispose);
            Widget at({String? error}) {
              final input = PmInput(value: 'x', focusNode: focus);
              return show(
                nameField(
                  error: error,
                  control: isInGroup
                      ? PmInputGroup(
                          input: input,
                          endButtons: [
                            PmButton(
                              label: 'Reset',
                              size: PmButtonSize.sm,
                              focusNode: other,
                            ),
                          ],
                        )
                      : input,
                ),
              );
            }

            await ear.show(at());
            if (isInGroup) other.requestFocus();
            await ear.pass();
            move(focus);
            await ear.show(at(error: fault));
            await ear.pass();
            expect(focus.hasFocus, isTrue);
            expect(ear.heard, isEmpty);
            expect(announcedAs(tester, 'Name').hint, fault);
            // The next error comes to a control that has the focus.
            await ear.show(at(error: 'Too long.'));
            await ear.pass();
            expect(ear.heard, ['Too long.']);
            ear.dispose();
          },
        );
      }
    }

    // The control of one Field becomes another one, together with the error.
    for (final (moment, isBehind) in [('before', false), ('behind', true)]) {
      for (final (name, next) in <(String, Widget Function(FocusNode))>[
        ('a Switch', (focus) => PmSwitch(label: 'On', focusNode: focus)),
        (
          'a Radio Group',
          (focus) => PmRadioGroup(items: items, value: 'b', focusNode: focus),
        ),
        (
          'another Input',
          (focus) => PmInput(key: const ValueKey('next'), focusNode: focus),
        ),
      ]) {
        testWidgets(
          'hears it with the control only when $name takes the place of '
          'one that had the focus and gets it, $moment the frame',
          (tester) async {
            final ear = Ear(tester);
            final nodes = [FocusNode(), FocusNode()];
            addTearDown(() {
              for (final node in nodes) {
                node.dispose();
              }
            });
            await ear.show(show(nameField(focusNode: nodes[0])));
            nodes[0].requestFocus();
            await ear.pass();
            void move() => nodes[1].requestFocus();
            isBehind
                ? WidgetsBinding.instance.addPostFrameCallback((_) => move())
                : move();
            await ear.show(
              show(nameField(control: next(nodes[1]), error: fault)),
            );
            await ear.pass();
            expect(nodes[1].hasFocus, isTrue);
            expect(ear.heard, isEmpty);
            expect(
              allAnnounced(tester).where((node) => node.hint == fault),
              hasLength(1),
            );
            ear.dispose();
          },
        );
      }
    }

    for (final name in ['Switch', 'Input Group', 'Textarea']) {
      testWidgets('hears it with the new $name on the same focus node', (
        tester,
      ) async {
        final ear = Ear(tester);
        final focus = FocusNode();
        addTearDown(focus.dispose);
        await ear.show(show(nameField(focusNode: focus)));
        focus.requestFocus();
        await ear.pass();
        final next = controls(focusNode: focus)[name]!;
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => focus.requestFocus(),
        );
        await ear.show(show(nameField(control: next, error: fault)));
        await ear.pass();
        expect(focus.hasFocus, isTrue);
        expect(announcedAs(tester, focusedLabel(tester)!).hint, fault);
        expect(ear.heard, isEmpty);
        // An error that changes after that is announced on its own.
        await ear.show(show(nameField(control: next, error: 'Too long.')));
        await ear.pass();
        expect(ear.heard, ['Too long.']);
        ear.dispose();
      });
    }

    testWidgets('hears it once when the focus comes with it and goes again', (
      tester,
    ) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await ear.show(show(nameField(focusNode: focus)));
      focus.requestFocus();
      await ear.show(show(nameField(focusNode: focus, error: fault)));
      expect(focusedLabel(tester), 'Name');
      expect(announcedAs(tester, 'Name').hint, fault);
      focus.unfocus();
      await ear.pass();
      expect(ear.heard, isEmpty);
      // The next error is one of its own.
      await ear.show(show(nameField(focusNode: focus, error: 'Too long.')));
      await ear.pass();
      expect(ear.heard, ['Too long.']);
      ear.dispose();
    });

    testWidgets('hears it by itself when the focus had come a frame before', (
      tester,
    ) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await ear.show(show(nameField(focusNode: focus)));
      focus.requestFocus();
      await ear.pass(frames: 1);
      expect(focusedLabel(tester), 'Name');
      await ear.show(show(nameField(focusNode: focus, error: fault)));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets('hears it by itself when the focus only goes on within the '
        'control', (tester) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      Widget at(String value, {String? error}) => show(
        nameField(
          error: error,
          control: PmRadioGroup(items: items, value: value, focusNode: focus),
        ),
      );
      await ear.show(at('a'));
      focus.requestFocus();
      await ear.pass();
      expect(focusedLabel(tester), 'One');
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
      await ear.show(at('b', error: fault));
      await ear.pass();
      expect(focusedLabel(tester), 'Two');
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets('hears nothing of an error that goes at once', (tester) async {
      final ear = Ear(tester);
      await ear.show(show(nameField()));
      await ear.show(show(nameField(error: fault)));
      await ear.show(show(nameField()));
      await ear.pass();
      expect(ear.heard, isEmpty);
      // Twice in two frames is once.
      await ear.show(show(nameField(error: fault)));
      await ear.show(show(nameField()));
      await ear.show(show(nameField(error: fault)));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets('hears another text with the control when the focus comes with '
        'that', (tester) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await ear.show(show(nameField(focusNode: focus)));
      await ear.show(show(nameField(focusNode: focus, error: fault)));
      WidgetsBinding.instance.addPostFrameCallback((_) => focus.requestFocus());
      await ear.show(show(nameField(focusNode: focus, error: 'Too long.')));
      await ear.pass();
      expect(ear.heard, isEmpty);
      ear.dispose();
    });

    testWidgets('hears one of two errors with its control, and the other by '
        'itself', (tester) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      // As after a press on "Save": both are wrong, and the first gets the focus.
      Widget at({String? one, String? two}) => show(
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmField(
              label: 'A',
              error: one,
              control: PmInput(focusNode: focus),
            ),
            PmField(label: 'B', error: two, control: const PmInput()),
          ],
        ),
      );
      await ear.show(at());
      focus.requestFocus();
      await ear.show(at(one: fault, two: 'Too long.'));
      await ear.pass();
      expect(ear.heard, ['Too long.']);
      expect(announcedAs(tester, 'A').hint, fault);
      ear.dispose();
    });

    testWidgets('hears it by itself when the focus goes to another Field', (
      tester,
    ) async {
      final ear = Ear(tester);
      final nodes = [FocusNode(), FocusNode()];
      addTearDown(() {
        for (final node in nodes) {
          node.dispose();
        }
      });
      Widget at({String? error}) => show(
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            PmField(
              label: 'One',
              error: error,
              control: PmInput(focusNode: nodes[0]),
            ),
            PmField(
              label: 'Two',
              control: PmInput(focusNode: nodes[1]),
            ),
          ],
        ),
      );
      await ear.show(at());
      nodes[0].requestFocus();
      await ear.pass(frames: 2);
      nodes[1].requestFocus();
      await ear.show(at(error: fault));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets('hears it by itself when the focus comes to a Button beside '
        'the Input', (tester) async {
      final ear = Ear(tester);
      final focus = FocusNode();
      addTearDown(focus.dispose);
      Widget at({String? error}) => show(
        nameField(
          error: error,
          control: PmInputGroup(
            input: const PmInput(),
            endButtons: [
              PmButton(label: 'Reset', size: PmButtonSize.sm, focusNode: focus),
            ],
          ),
        ),
      );
      await ear.show(at());
      focus.requestFocus();
      await ear.show(at(error: fault));
      await ear.pass();
      expect(ear.heard, [fault]);
      ear.dispose();
    });

    testWidgets(
      'hears the description with the control, and not at each letter',
      (tester) async {
        final ear = Ear(tester);
        await ear.show(
          page(
            SizedBox(
              width: 400,
              child: Writing(
                (value, onValueChange) => PmField(
                  label: 'Instructions',
                  description: '${value.length} of 2,000 characters',
                  control: PmTextarea(
                    value: value,
                    onValueChange: onValueChange,
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.showKeyboard(caret);
        var text = '';
        for (final letter in 'Answer in Indonesian'.split('')) {
          text += letter;
          await tester.write(text);
          ear.listen();
          expect(
            announcedAs(tester, 'Instructions').hint,
            '${text.length} of 2,000 characters',
          );
        }
        expect(ear.heard, isEmpty);
        ear.dispose();
      },
    );
  });

  group('its room', () {
    /// The empty room between the parts, from the top to the bottom.
    List<double> gaps(WidgetTester tester, Finder control) {
      final label = tester.getRect(find.text('Name'));
      final place = tester.getRect(control);
      final help = tester.getRect(find.text(hint));
      return [place.top - label.bottom, help.top - place.bottom];
    }

    testWidgets('is 12 around a Radio Group and 6 around all others', (
      tester,
    ) async {
      for (final MapEntry(key: name, value: control) in controls().entries) {
        await tester.pumpWidget(show(nameField(control: control)));
        expect(
          gaps(tester, find.byType(control.runtimeType)),
          name == 'Radio Group' ? [12, 12] : [6, 6],
          reason: name,
        );
        expect(
          tester.getRect(field).height,
          tester.getRect(find.text(hint)).bottom -
              tester.getRect(find.text('Name')).top,
        );
      }
    });

    for (final (name, wrap) in <(String, Widget Function(Widget))>[
      ('itself', (child) => child),
      ('in a wrapper', (child) => Center(heightFactor: 1, child: child)),
      (
        'in one that builds late',
        (child) => LayoutBuilder(builder: (_, _) => child),
      ),
      (
        'in one that has a height of its own',
        (child) => SizedBox(height: 200, child: child),
      ),
    ]) {
      testWidgets('follows another control in the same frame, $name', (
        tester,
      ) async {
        final all = controls();
        final [radio, input] = [
          wrap(
            KeyedSubtree(
              key: const ValueKey('radio'),
              child: all['Radio Group']!,
            ),
          ),
          wrap(
            KeyedSubtree(key: const ValueKey('input'), child: all['Input']!),
          ),
        ];
        final control = find.byKey(const ValueKey('control'));
        Widget at(Widget child) => show(
          nameField(
            control: KeyedSubtree(key: const ValueKey('control'), child: child),
          ),
        );
        for (final (child, gap) in [
          (radio, 12.0),
          (input, 6.0),
          (radio, 12.0),
        ]) {
          await tester.pumpWidget(at(child));
          expect(gaps(tester, control), [gap, gap]);
        }
        // Also when the Field is not built again with it.
        final turning = GlobalKey<TurningState>();
        await tester.pumpWidget(at(Turning([radio, input], key: turning)));
        for (final (index, gap) in [(0, 12.0), (1, 6.0), (0, 12.0)]) {
          turning.currentState!.turn(index);
          await tester.pump();
          expect(gaps(tester, control), [gap, gap]);
          expect(tester.takeException(), isNull);
        }
      });
    }

    // Flutter lays out nothing around a box of a fixed size when only what is built in there changes. So the
    // gap follows there one frame later, and the names at once.
    for (final (name, wrap) in <(String, Widget Function(Widget))>[
      ('the Field', (child) => child),
      (
        'a page that builds late',
        (child) => LayoutBuilder(builder: (_, _) => child),
      ),
    ]) {
      testWidgets(
        'follows another control that is built while a box of a fixed '
        'size is laid out, in $name',
        (tester) async {
          final semantics = tester.ensureSemantics();
          final all = controls();
          const box = ValueKey('box');
          final turning = GlobalKey<TurningState>();
          await tester.pumpWidget(
            show(
              wrap(
                nameField(
                  control: SizedBox(
                    key: box,
                    width: 300,
                    height: 200,
                    child: Turning([
                      for (final name in ['Input', 'Radio Group', 'Switch'])
                        LayoutBuilder(builder: (_, _) => all[name]!),
                    ], key: turning),
                  ),
                ),
              ),
            ),
          );
          expect(gaps(tester, find.byKey(box)), [6, 6]);
          for (final (at, room, said) in [
            (1, 12.0, hint),
            (2, 6.0, ''),
            (1, 12.0, hint),
            (0, 6.0, hint),
          ]) {
            turning.currentState!.turn(at);
            await tester.pump();
            expect(tester.takeException(), isNull);
            expect(allAnnouncedAs(tester, 'Name').single.hint, said);
            expect(tester.binding.hasScheduledFrame, isTrue);
            await tester.pump();
            expect(gaps(tester, find.byKey(box)), [room, room]);
            expect(allAnnouncedAs(tester, 'Name').single.hint, said);
            expect(tester.binding.hasScheduledFrame, isFalse);
          }
          semantics.dispose();
        },
      );
    }

    testWidgets('has no gap for a part that is not there', (tester) async {
      await tester.pumpWidget(show(nameField(description: null)));
      expect(tester.getSize(field), const Size(400, 20 + 6 + 48));
      // Several stand as far apart as the application says.
      await tester.pumpWidget(
        show(
          Column(
            mainAxisSize: MainAxisSize.min,
            spacing: 20,
            children: [
              nameField(),
              const PmField(label: 'Other', control: PmInput()),
            ],
          ),
        ),
      );
      expect(
        tester.getTopLeft(find.text('Other')).dy -
            tester.getBottomLeft(find.text(hint)).dy,
        20,
      );
    });

    testWidgets('wraps its texts in the width of the Field', (tester) async {
      const long = PmField(
        label: 'The name that stands beside each of your messages',
        description:
            'Shown to the agent, in shared sessions and in every report.',
        control: PmInput(),
      );
      for (final direction in TextDirection.values) {
        await tester.pumpWidget(show(long, width: 200, direction: direction));
        final place = tester.getRect(field);
        expect(place.width, 200);
        final (label, help) = (
          tester.getRect(find.text(long.label)),
          tester.getRect(find.text(long.description!)),
        );
        expect(label.height, greaterThan(40));
        expect(help.height, greaterThan(32));
        expect(tester.getRect(find.byType(PmInput)).top, label.bottom + 6);
        for (final text in [label, help]) {
          direction == TextDirection.ltr
              ? expect(text.left, place.left)
              : expect(text.right, place.right);
        }
        await tester.pumpWidget(
          show(nameField(control: controls()['Switch']), direction: direction),
        );
        final short = tester.getRect(field);
        for (final part in [find.text('Name'), find.byType(PmSwitch)]) {
          final rect = tester.getRect(part);
          expect(rect.width, lessThan(100));
          direction == TextDirection.ltr
              ? expect(rect.left, short.left)
              : expect(rect.right, short.right);
        }
      }
    });

    testWidgets('is as wide as its widest part where nothing limits it', (
      tester,
    ) async {
      Widget at(Widget field) =>
          page(Row(mainAxisSize: MainAxisSize.min, children: [field]));
      await tester.pumpWidget(at(nameField()));
      final help = tester.getSize(find.text(hint)).width;
      expect(help, greaterThan(208));
      expect(tester.getSize(field).width, help);
      await tester.pumpWidget(at(nameField(description: null)));
      expect(tester.getSize(field).width, 208);
    });

    testWidgets('grows with the text of the user', (tester) async {
      await tester.pumpWidget(show(nameField(description: 'Seen.')));
      final before = tester.getSize(find.text('Seen.'));
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpAndSettle();
      expect(tester.getSize(find.text('Seen.')), before * 2);
      expect(
        tester.getSize(field).height,
        2 * 20 + 6 + 48 + 6 + 2 * before.height,
      );
    });
  });

  testWidgets('its texts leave a small control below it its press area', (
    tester,
  ) async {
    final told = <String>[];
    await tester.pumpWidget(
      show(
        Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            nameField(),
            PmSwitch(label: 'On', onCheckedChange: (on) => told.add('$on')),
          ],
        ),
      ),
    );
    final middle = tester.getCenter(find.byType(PmSwitch));
    expect(tester.getRect(find.text(hint)).bottom, greaterThan(middle.dy - 24));
    await expectPressArea(tester, middle, told: told, value: 'true');
  });

  testWidgets('it may be asked for its size before it is laid out', (
    tester,
  ) async {
    for (final MapEntry(key: name, value: control) in controls().entries) {
      await tester.pumpWidget(
        page(
          IntrinsicHeight(
            child: IntrinsicWidth(child: nameField(control: control)),
          ),
        ),
      );
      expect(tester.takeException(), isNull, reason: name);
      expect(
        tester.getSize(field).width,
        greaterThanOrEqualTo(tester.getSize(find.text(hint)).width),
      );
    }
  });

  group('its look', () {
    testWidgets('has the texts of the contract, with digits of one width', (
      tester,
    ) async {
      TextStyle style(String text) =>
          tester.renderObject<RenderParagraph>(find.text(text)).text.style!;
      await tester.pumpWidget(show(nameField()));
      final (label, help) = (style('Name'), style(hint));
      expect((label.fontSize, label.color), (14, light.foreground));
      expect((help.fontSize, help.color), (12, light.mutedForeground));
      await tester.pumpWidget(show(nameField(error: fault)));
      final error = style(fault);
      expect((error.fontSize, error.color), (12, light.destructiveText));
      for (final one in [help, error]) {
        expect(one.fontFeatures, const [FontFeature.tabularFigures()]);
      }
    });

    testWidgets('is the same in a Card and in a text of another look', (
      tester,
    ) async {
      List<Object?> look() => [
        for (final text in tester.renderObjectList<RenderParagraph>(
          find.descendant(of: field, matching: find.byType(RichText)),
        ))
          (
            text.text.style,
            text.size,
            text.textAlign,
            text.localToGlobal(
              Offset.zero,
              ancestor: tester.renderObject(field),
            ),
          ),
        for (final one in drawnBy(field)) (one.color, one.width),
      ];
      await tester.pumpWidget(show(nameField(error: fault), width: 300));
      final bare = look();
      expect(bare, hasLength(greaterThan(3)));
      await tester.pumpWidget(
        page(
          Center(
            child: SizedBox(
              width: 300 + 2 * PmSpace.base.s16,
              child: PmCard(content: nameField(error: fault)),
            ),
          ),
        ),
      );
      expect(tester.getSize(field).width, 300);
      expect(look(), bare);
      await tester.pumpWidget(
        show(
          DefaultTextStyle(
            style: const TextStyle(fontStyle: FontStyle.italic, wordSpacing: 9),
            textAlign: TextAlign.center,
            maxLines: 1,
            child: nameField(error: fault),
          ),
          width: 300,
        ),
      );
      expect(look(), bare);
    });

    testWidgets('dims all of it once while it is disabled', (tester) async {
      for (final MapEntry(key: name, value: control) in controls().entries) {
        await tester.pumpWidget(
          show(nameField(disabled: true, control: control)),
        );
        expect(dimsOf(tester, field), [PmOpacity.base.disabled], reason: name);
        await tester.pumpWidget(show(nameField(control: control)));
        expect(dimsOf(tester, field), isEmpty, reason: name);
      }
      // Nor again when the control says so too.
      await tester.pumpWidget(
        show(
          nameField(
            disabled: true,
            control: const PmInputGroup(
              input: PmInput(disabled: true),
              endButtons: [
                PmButton(label: 'Off', size: PmButtonSize.sm, disabled: true),
              ],
            ),
          ),
        ),
      );
      expect(dimsOf(tester, field), [PmOpacity.base.disabled]);
    });

    testWidgets('while it is disabled, nothing in it takes a press or a key', (
      tester,
    ) async {
      final told = <Object>[];
      for (final MapEntry(key: name, value: control) in controls(
        onChange: told.add,
      ).entries) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(
          show(nameField(disabled: true, control: control)),
        );
        await tester.tap(find.byType(control.runtimeType), warnIfMissed: false);
        await tab(tester);
        await tester.sendKeyEvent(LogicalKeyboardKey.space);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await tester.pump();
        expect(FocusManager.instance.primaryFocus, isA<FocusScopeNode>());
        expect(told, isEmpty, reason: name);
      }
    });
  });

  testWidgets('its control takes no press where it stands no more', (
    tester,
  ) async {
    final told = <Object>[];
    final all = controls(onChange: told.add);
    for (final (name, at) in [
      ('Radio Group', find.text('One')),
      ('Toggle Group', find.text('One')),
      ('Checkbox', find.byType(PmCheckbox)),
      ('Switch', find.byType(PmSwitch)),
      ('Toggle', find.byType(PmToggle)),
      ('Button', find.byType(PmButton)),
    ]) {
      Widget moved(double y) => show(
        Padding(
          padding: EdgeInsets.only(top: y),
          child: nameField(control: all[name]),
        ),
      );
      await tester.pumpWidget(moved(0));
      await tester.pumpAndSettle();
      final finger = await tester.startGesture(tester.getCenter(at.first));
      await tester.pump(ms50);
      await tester.pumpWidget(moved(200));
      await finger.up();
      await tester.pumpAndSettle();
      expect(told, isEmpty, reason: name);
      await tester.tap(at.first);
      expect(told, hasLength(1), reason: name);
      told.clear();
      await tester.pumpAndSettle();
    }
  });

  testWidgets('its control keeps its text and its focus through an error', (
    tester,
  ) async {
    await tester.pumpWidget(show(nameField(value: 'four')));
    await tester.tapAt(tester.letterAt(2));
    await tester.pump(kDoubleTapTimeout);
    final state = tester.editable;
    for (final next in [
      nameField(value: 'four', error: fault),
      nameField(value: 'four', description: null),
      nameField(value: 'four'),
    ]) {
      await tester.pumpWidget(show(next));
      await tester.pump();
      expect(tester.editable, same(state));
      expect(tester.editable.widget.focusNode.hasFocus, isTrue);
      expect(tester.shown.selection, const TextSelection.collapsed(offset: 2));
    }
  });
}
