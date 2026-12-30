// The sweep for text at 200%, proven with trial examples that each leave one text too little room.
// Every one of them has room enough for text of the usual size.

import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/shared/part.dart';
import 'package:pickman_gallery/mounts.g.dart';

import '../cases/contract.dart';
import '../cases/trial.dart';
import 'text.dart';
import 'trial_page.dart';

/// These stand in for components of the kit: the sweep knows a component by its name.
class PmBadge extends StatelessWidget {
  const PmBadge(this.child, {super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

class PmSelect extends PmBadge {
  const PmSelect(super.child, {super.key});
}

class PmInputGroup extends PmBadge {
  const PmInputGroup(super.child, {super.key});
}

class PmTypography extends PmBadge {
  const PmTypography(super.child, {super.key});
}

/// About 95 wide and 20 high, and twice of both at 200%.
const _words = 'Reduce motion';

/// More than two lines at 200%, and fewer at the usual size.
const _sentence =
    'Every edit can be undone from the session, also in a moved file.';

Widget room({double? width, double? height, required Widget child}) => Align(
  alignment: Alignment.topLeft,
  heightFactor: 1,
  child: SizedBox(width: width, height: height, child: child),
);

/// One line with an ellipsis, in too little room.
const _line = SizedBox(
  width: 120,
  child: Text(_words, maxLines: 1, overflow: TextOverflow.ellipsis),
);

/// A small window onto [_words], as the pill of a Toggle Group is one onto the labels in its colour.
final _pill = ClipRect(
  child: SizedBox(
    width: 120,
    height: 24,
    child: OverflowBox(
      maxWidth: double.infinity,
      maxHeight: double.infinity,
      alignment: Alignment.topLeft,
      child: const Text(_words),
    ),
  ),
);

/// At most two lines, with an ellipsis at the end of the last one.
const _twoLines = Text(_sentence, maxLines: 2, overflow: TextOverflow.ellipsis);

/// An icon that grows out of a part of 16, on all four sides alike.
Widget _tightIcon({Clip clip = Clip.none}) => ClipRect(
  clipBehavior: clip,
  child: const SizedBox.square(
    dimension: 16,
    child: OverflowBox(
      maxWidth: double.infinity,
      maxHeight: double.infinity,
      child: PmIcon(PmIcons.eye),
    ),
  ),
);

Widget _besideWords(double gap, {Clip clip = Clip.none}) => Row(
  mainAxisSize: MainAxisSize.min,
  children: [
    _tightIcon(clip: clip),
    SizedBox(width: gap),
    const Text(_words),
  ],
);

/// A contract by its name alone.
CaseContract called(String name) => CaseContract({...trial.json, 'name': name});

typedef _Trial = ({
  String name,
  String fault,
  Mount mount,
  Json example,
  CaseContract contract,
});

_Trial _trial(
  String name,
  Widget Function(Json options, Emit emit) mount, {
  String fault = '',
  Json example = const {},
  CaseContract? contract,
}) => (
  name: name,
  fault: fault,
  mount: mount,
  example: example,
  contract: contract ?? trial,
);

/// The names of the 26 components, as a contract writes them: `ToggleGroup`.
Set<String> _names() {
  final source = File('../../tools/contracts/names.ts').readAsStringSync();
  final list = source.split('const TITLES = [').last.split(']').first;
  return {
    for (final title in RegExp('"(.+)"').allMatches(list))
      title[1]!.replaceAll(' ', ''),
  };
}

void main() {
  test('the lists of the sweep name only components of the kit', () {
    final names = _names();
    expect(names, hasLength(26));
    expect({...oneLine.keys, severalLines}.difference(names), isEmpty);
  });

  for (final (:name, :fault, :mount, :example, :contract) in [
    _trial(
      'a row that overflows',
      (_, _) => room(width: 120, child: const Row(children: [Text(_words)])),
      fault: 'A RenderFlex overflowed',
    ),
    _trial(
      'a text in a box that does not grow with it',
      (_, _) => room(height: 24, child: const Text(_words)),
      fault: '"$_words" is cut',
    ),
    _trial(
      'an icon in a box that does not grow with the text',
      (_, _) => const SizedBox.square(
        dimension: 16,
        child: FittedBox(child: PmIcon(PmIcons.eye)),
      ),
      fault: 'the icon eye does not grow with the text size',
    ),
    _trial(
      'a Spinner in a box that does not grow with the text',
      (_, _) => const SizedBox.square(
        dimension: 16,
        child: FittedBox(child: PmSpinner()),
      ),
      fault: 'a Spinner does not grow with the text size',
    ),
    _trial(
      'an icon of 24 that does not grow',
      (_, _) => const SizedBox.square(
        dimension: 24,
        child: FittedBox(child: PmIcon(PmIcons.eye)),
      ),
      fault: 'the icon eye does not grow with the text size',
    ),
    _trial(
      'a large Spinner that does not grow',
      (_, _) => const SizedBox.square(
        dimension: 24,
        child: FittedBox(child: PmSpinner(size: PmSpinnerSize.lg)),
      ),
      fault: 'a Spinner does not grow with the text size',
    ),
    _trial(
      'an icon that is given a size which has grown already',
      (_, _) => Builder(
        builder: (context) =>
            PmIcon(PmIcons.eye, size: 16 * PmTheme.of(context).iconScale),
      ),
      fault: 'the icon eye grows more than the text',
    ),
    _trial(
      'a Spinner that grows twice',
      (_, _) => Builder(
        builder: (context) => SizedBox.square(
          dimension: 16 * math.pow(PmTheme.of(context).iconScale, 2).toDouble(),
          child: const FittedBox(child: PmSpinner()),
        ),
      ),
      fault: 'a Spinner grows more than the text',
    ),
    _trial(
      'an icon that is larger than its part and lies over what stands beside it',
      (_, _) => _besideWords(4),
      fault: 'the icon eye is larger than its part and lies over what stands beside it',
    ),
    _trial(
      'a text on one line that ends with an ellipsis, in no component that may',
      (_, _) => room(child: _line),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text of which the last lines are left out',
      (_, _) => room(width: 120, child: const Text(_words, maxLines: 1)),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text that something around it cuts off',
      (_, _) => ClipRect(
        child: SizedBox(
          height: 24,
          child: OverflowBox(
            maxHeight: double.infinity,
            alignment: Alignment.topLeft,
            child: const Text(_words),
          ),
        ),
      ),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text that leaves the window',
      (_, _) => const Padding(
        padding: EdgeInsets.only(left: 240),
        child: SizedBox(
          height: 48,
          width: 110,
          child: OverflowBox(
            maxWidth: double.infinity,
            alignment: Alignment.topLeft,
            child: Text(_words),
          ),
        ),
      ),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text field that is lower than its line',
      (_, emit) => room(
        width: 200,
        height: 20,
        child: Writing(emit: emit, start: _words),
      ),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a one-line text that is cut without an ellipsis',
      (_, _) => PmBadge(
        room(
          width: 120,
          child: const Text(
            _words,
            softWrap: false,
            overflow: TextOverflow.clip,
          ),
        ),
      ),
      fault: '"$_words" is cut',
    ),
    _trial(
      'two lines with an ellipsis, in a component that has one',
      (_, _) => const PmBadge(_twoLines),
      fault: '"$_sentence" is cut',
    ),
    _trial(
      'a Typography that ends without an ellipsis',
      (_, _) => const PmTypography(Text(_sentence, maxLines: 2)),
      fault: '"$_sentence" is cut',
    ),
    _trial(
      'a row of a list that should wrap',
      (_, _) => PmSelect(room(child: const Part('row/on', child: _line))),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text of an Input Group that is none of the two beside its Input',
      (_, _) => PmInputGroup(room(child: const Part('frame', child: _line))),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text that keeps its size',
      // RichText follows the size of the user only when it is told to.
      (_, _) => RichText(
        text: const TextSpan(text: _words, style: TextStyle(fontSize: 14)),
      ),
      fault: '"$_words" does not grow',
    ),
    _trial(
      'a text field that grows less than the user asks for',
      (_, emit) => MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.9,
        child: Writing(emit: emit, start: _words),
      ),
      fault: '"$_words" does not grow',
    ),
    _trial(
      'the piece of a label that a screen reader hears twice',
      (_, _) => Stack(children: [const Text(_words), _pill]),
      fault: '"$_words" is cut',
    ),
    _trial(
      'a text that no screen reader hears and that stands nowhere as a whole',
      (_, _) => ExcludeSemantics(
        child: stack([room(height: 24, child: const Text(_words))]),
      ),
      fault: '"$_words" is cut',
    ),
    _trial(
      'what a step has opened',
      (options, emit) => stack([
        Control(onPress: () => emit('onCheckedChange', true)),
        if (options['checked'] == true) _line,
      ]),
      example: const {
        'do': [
          {'press': 'control'},
        ],
      },
      fault: '"$_words" is cut',
    ),
  ]) {
    testWidgets('finds $name', (tester) async {
      Future<List<String>> cuts(double textScale) => cutsOf(
        tester,
        exampleOf(mount, example),
        contract: contract,
        textScale: textScale,
      );
      expect(await cuts(1), isEmpty, reason: 'at the usual size');
      expect(await cuts(2), [contains(fault)]);
    });
  }

  for (final (:name, fault: _, :mount, :example, :contract) in [
    _trial(
      'an icon and a Spinner by themselves',
      (_, _) => stack(const [PmIcon(PmIcons.eye), PmSpinner()]),
    ),
    _trial(
      'an icon that reaches out of its part into the gap alone',
      (_, _) => _besideWords(24),
    ),
    _trial(
      'an icon that reaches out of its part and is cut off there',
      (_, _) => _besideWords(4, clip: Clip.hardEdge),
    ),
    _trial(
      'an icon on the corner of something',
      (_, _) => stack([
        Stack(
          clipBehavior: Clip.none,
          children: [
            const Text(_words),
            Positioned(right: 0, top: 0, child: _tightIcon()),
          ],
        ),
      ]),
    ),
    _trial(
      'an icon as large as its part that is moved onto something',
      (_, _) => stack([
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(_words),
            Transform.translate(
              offset: const Offset(-12, -8),
              child: const PmIcon(PmIcons.eye),
            ),
          ],
        ),
      ]),
    ),
    _trial(
      'an icon that is on its way round, close to its words',
      (_, _) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Transform.rotate(
            angle: math.pi / 4,
            child: const PmIcon(PmIcons.chevron),
          ),
          const SizedBox(width: 2),
          const Text(_words),
        ],
      ),
    ),
    _trial(
      'a text that wraps',
      (_, _) => room(width: 120, child: const Text(_words)),
    ),
    _trial(
      'the one line of a Badge, with its ellipsis',
      (_, _) => PmBadge(room(child: _line)),
    ),
    _trial(
      'the one line of a closed Select',
      (_, _) => PmSelect(room(child: const Part('trigger', child: _line))),
    ),
    for (final part in ['startText', 'endText'])
      _trial(
        'the $part of an Input Group',
        (_, _) => PmInputGroup(room(child: Part(part, child: _line))),
      ),
    _trial(
      'a Typography that has an ellipsis on its last line',
      (_, _) => const PmTypography(_twoLines),
    ),
    _trial(
      'the row of a menu, which stands above the page and outside its component',
      (_, _) => const Above(Part('row/on', child: _line)),
      contract: called('DropdownMenu'),
    ),
    _trial(
      'a text that the page scrolls to',
      (_, _) => const Padding(
        padding: EdgeInsets.only(top: 1000),
        child: Text(_words),
      ),
    ),
    _trial(
      'a line that scrolls sideways',
      (_, _) => room(
        width: 120,
        child: const SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Text(_words),
        ),
      ),
    ),
    _trial(
      'a text that nobody sees',
      (_, _) => const Opacity(opacity: 0, child: _line),
    ),
    _trial(
      'a text within the line of another one, which grows with that line',
      (_, _) => Text.rich(
        TextSpan(
          text: 'Press ',
          children: [
            WidgetSpan(
              child: MediaQuery.withNoTextScaling(child: const Text(_words)),
            ),
          ],
        ),
      ),
    ),
    _trial(
      'a text that shrinks a little with its button',
      (_, _) => Transform.scale(scale: 0.97, child: const Text(_words)),
    ),
    for (final (name, hidden) in [
      ('ExcludeSemantics', ExcludeSemantics(child: _pill)),
      ('Semantics', Semantics(excludeSemantics: true, child: _pill)),
    ])
      _trial(
        'the piece of a label that is drawn twice, the second time in $name',
        (_, _) => Stack(children: [const Text(_words), hidden]),
      ),
    _trial(
      'the content of something that is folded up',
      (_, _) => const ClipRect(
        child: Align(
          alignment: Alignment.topLeft,
          heightFactor: 0,
          child: Text(_words),
        ),
      ),
    ),
  ]) {
    testWidgets('leaves $name alone', (tester) async {
      expect(
        await cutsOf(tester, exampleOf(mount, example), contract: contract),
        isEmpty,
      );
    });
  }
}
