// One test for each row of the two tables in section 8 of components.md: from what Flutter tells a
// screen reader, the runner reads the names of the contracts, and no other.

import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'contract.dart';
import 'trial.dart';

void _nothing() {}

/// A part that is announced like this.
Widget _node(SemanticsProperties properties, [Widget? child]) =>
    Semantics.fromProperties(
      container: true,
      explicitChildNodes: child != null,
      properties: properties,
      child: child ?? const SizedBox(width: 100, height: 48),
    );

Widget _role(SemanticsRole role, [Widget? child]) =>
    _node(SemanticsProperties(role: role, label: 'It'), child);

Widget _button({bool? selected, bool? expanded, String? value, String? hint}) =>
    _node(
      SemanticsProperties(
        button: true,
        label: 'It',
        selected: selected,
        expanded: expanded,
        value: value,
        hint: hint,
      ),
    );

void main() {
  /// Each entry is an element, what a case may expect of it, and what it may not.
  void row(String name, List<(Widget, Json, List<Json>)> elements) =>
      testWidgets(name, (tester) async {
        for (final (element, right, wrong) in elements) {
          Future<List<String>> read(Json access) => run(
            tester,
            (options, emit) => element,
            expect: {'access': access},
          );
          expect(await read(right), isEmpty, reason: '$right');
          for (final access in wrong) {
            expect(await read(access), hasLength(1), reason: '$access');
          }
        }
      });

  const isButton = {'role': 'button'};
  const isGroup = {'role': 'group'};

  group('the runner reads the role', () {
    row('button', [
      (
        _button(),
        isButton,
        [
          {'role': 'link'},
          {'role': 'combobox'},
          {'role': 'none'},
          {'role': 'separator'},
        ],
      ),
    ]);
    row('link', [
      (
        _node(const SemanticsProperties(link: true, label: 'It')),
        {'role': 'link'},
        [isButton],
      ),
    ]);
    row('switch', [
      for (final on in [true, false])
        (
          _node(SemanticsProperties(toggled: on, label: 'It')),
          {'role': 'switch', 'checked': on},
          [
            {'role': 'checkbox'},
            {'checked': !on},
          ],
        ),
    ]);
    row('checkbox', [
      for (final on in [true, false])
        (
          _node(SemanticsProperties(checked: on, label: 'It')),
          {'role': 'checkbox', 'checked': on, 'mixed': false},
          [
            {'role': 'switch'},
            {'checked': !on},
            {'mixed': true},
          ],
        ),
      (
        _node(const SemanticsProperties(mixed: true, label: 'It')),
        {'role': 'checkbox', 'mixed': true, 'checked': false},
        [
          {'mixed': false},
        ],
      ),
    ]);
    row('radio, radiogroup', [
      (
        _node(
          const SemanticsProperties(
            checked: true,
            inMutuallyExclusiveGroup: true,
            label: 'It',
          ),
        ),
        {'role': 'radio', 'checked': true},
        [
          {'role': 'checkbox'},
        ],
      ),
      (
        _role(SemanticsRole.radioGroup),
        {'role': 'radiogroup', 'name': 'It'},
        [isGroup],
      ),
    ]);
    row('group', [
      (
        _node(const SemanticsProperties(label: 'It'), _button()),
        {'role': 'group', 'name': 'It'},
        [
          {'role': 'radiogroup'},
        ],
      ),
      // A text alone is no group.
      (
        _node(const SemanticsProperties(label: 'It')),
        {'role': 'none', 'name': 'It'},
        [isGroup],
      ),
    ]);
    row('tablist, tab, tabpanel', [
      (
        _role(
          SemanticsRole.tabBar,
          _node(
            const SemanticsProperties(
              role: SemanticsRole.tab,
              selected: true,
              label: 'General',
              onTap: _nothing,
            ),
          ),
        ),
        {'role': 'tablist'},
        [isGroup],
      ),
      (
        _node(
          const SemanticsProperties(
            role: SemanticsRole.tab,
            selected: true,
            label: 'General',
            onTap: _nothing,
          ),
        ),
        {'role': 'tab', 'selected': true},
        [
          {'selected': false},
        ],
      ),
      (_role(SemanticsRole.tabPanel), {'role': 'tabpanel'}, [isGroup]),
    ]);
    row('textbox', [
      for (final (multiline, obscured) in [
        (false, false),
        (true, false),
        (false, true),
      ])
        (
          _node(
            SemanticsProperties(
              textField: true,
              multiline: multiline,
              obscured: obscured,
              label: 'It',
              // What the user wrote, and not the word for busy.
              value: 'Loading',
            ),
          ),
          {'role': 'textbox', 'value': 'Loading', 'busy': false},
          [
            {'role': 'combobox'},
          ],
        ),
    ]);
    row('combobox', [
      (
        _button(expanded: false, value: 'Compact'),
        {'role': 'combobox', 'expanded': false, 'value': 'Compact'},
        [
          {'expanded': true},
          {'value': 'Wide'},
          {'role': 'textbox'},
        ],
      ),
      // The trigger of a menu is a button that says the same.
      (_button(expanded: true), {'role': 'button', 'expanded': true}, []),
    ]);
    row('listbox, option', [
      (
        _role(
          SemanticsRole.list,
          _node(
            const SemanticsProperties(
              role: SemanticsRole.listItem,
              selected: true,
              label: 'Compact',
            ),
          ),
        ),
        {'role': 'listbox'},
        [isGroup],
      ),
      (
        _role(
          SemanticsRole.list,
          _node(
            const SemanticsProperties(
              role: SemanticsRole.listItem,
              selected: true,
              label: 'Compact',
            ),
          ),
        ),
        {'role': 'option', 'name': 'Compact', 'selected': true},
        [
          {'role': 'option', 'selected': false},
        ],
      ),
    ]);
    row('dialog, alertdialog', [
      (
        _role(SemanticsRole.dialog),
        {'role': 'dialog'},
        [
          {'role': 'alertdialog'},
        ],
      ),
      (
        _role(SemanticsRole.alertDialog),
        {'role': 'alertdialog'},
        [
          {'role': 'dialog'},
        ],
      ),
    ]);
    row('menu, menuitem, menuitemcheckbox, menuitemradio', [
      for (final (role, name, checked) in [
        (SemanticsRole.menuItem, 'menuitem', null),
        (SemanticsRole.menuItemCheckbox, 'menuitemcheckbox', true),
        (SemanticsRole.menuItemRadio, 'menuitemradio', false),
      ])
        for (final expected in [
          {'role': 'menu', 'name': 'It'},
          {'role': name, 'name': 'Row', 'checked': ?checked},
        ])
          (
            _role(
              SemanticsRole.menu,
              _node(
                SemanticsProperties(role: role, label: 'Row', checked: checked),
              ),
            ),
            expected,
            [
              {'role': 'option'},
            ],
          ),
    ]);
    row('tooltip', [
      (
        _node(
          const SemanticsProperties(
            button: true,
            label: 'It',
            tooltip: 'Copy the path',
          ),
        ),
        {'role': 'tooltip', 'name': 'Copy the path'},
        [
          {'role': 'tooltip', 'name': 'It'},
        ],
      ),
      (
        _button(),
        isButton,
        [
          {'role': 'tooltip'},
        ],
      ),
    ]);
    row('status, alert', [
      (
        _role(SemanticsRole.status),
        {'role': 'status', 'name': 'It'},
        [
          {'role': 'alert'},
        ],
      ),
      (
        _role(SemanticsRole.alert),
        {'role': 'alert', 'name': 'It'},
        [
          {'role': 'status'},
        ],
      ),
    ]);
    row('separator, which Flutter does not announce', [
      (box('control'), {'role': 'separator'}, [isButton]),
      (box('control'), {'role': 'none'}, []),
      (
        _node(const SemanticsProperties(label: 'It')),
        {'name': 'It'},
        [
          {'role': 'separator'},
        ],
      ),
    ]);
    row('heading', [
      (
        _node(
          const SemanticsProperties(header: true, headingLevel: 2, label: 'It'),
        ),
        {'role': 'heading', 'level': 2},
        [
          {'level': 1},
        ],
      ),
      // Both the flag and the level are needed.
      (
        _node(const SemanticsProperties(header: true, label: 'It')),
        {'name': 'It'},
        [
          {'role': 'heading'},
        ],
      ),
    ]);
    // Flutter has more roles than the table. What is announced as one of them has a role.
    row('none, of nothing that Flutter gives a role', [
      (
        _node(const SemanticsProperties(label: 'It')),
        {'role': 'none', 'name': 'It'},
        [isButton],
      ),
      for (final element in [
        _role(SemanticsRole.main),
        _role(SemanticsRole.form),
        _role(SemanticsRole.loadingSpinner),
        // One that says nothing else is announced, too.
        _node(const SemanticsProperties(role: SemanticsRole.main)),
        _node(const SemanticsProperties(image: true, label: 'It')),
        _node(const SemanticsProperties(header: true, label: 'It')),
        _node(const SemanticsProperties(slider: true, label: 'It')),
        _node(const SemanticsProperties(keyboardKey: true, label: 'It')),
      ])
        (
          element,
          {'disabled': false},
          [
            {'role': 'none'},
          ],
        ),
    ]);
  });

  group('the runner reads', () {
    row('the name', [
      (
        _button(),
        {'name': 'It'},
        [
          {'name': 'Its'},
        ],
      ),
    ]);
    row('the description, with a tooltip at its end', [
      (
        _button(hint: 'It is copied.'),
        {'description': 'It is copied.'},
        [
          {'description': 'It'},
        ],
      ),
      (
        _node(
          const SemanticsProperties(
            button: true,
            label: 'It',
            hint: 'per day',
            tooltip: 'The whole text',
          ),
        ),
        {'name': 'It', 'description': 'per day The whole text'},
        [
          {'description': 'per day'},
        ],
      ),
    ]);
    row('pressed, from selected on a button', [
      for (final on in [true, false])
        (
          _button(selected: on),
          {'role': 'button', 'pressed': on},
          [
            {'pressed': !on},
            {'selected': on},
          ],
        ),
    ]);
    row('busy, from the word for loading as the value', [
      (
        _button(value: 'Loading'),
        {'busy': true},
        [
          {'busy': false},
          {'value': 'Loading'},
        ],
      ),
      (
        _button(value: 'Compact'),
        {'busy': false},
        [
          {'busy': true},
        ],
      ),
    ]);
    row('invalid', [
      for (final invalid in [true, false])
        (
          _node(
            SemanticsProperties(
              textField: true,
              label: 'It',
              validationResult: invalid
                  ? SemanticsValidationResult.invalid
                  : SemanticsValidationResult.valid,
            ),
          ),
          {'invalid': invalid},
          [
            {'invalid': !invalid},
          ],
        ),
    ]);
    row('required', [
      for (final required in [true, false])
        (
          _node(
            SemanticsProperties(
              textField: true,
              label: 'It',
              isRequired: required,
            ),
          ),
          {'required': required},
          [
            {'required': !required},
          ],
        ),
    ]);

    testWidgets(
      'what is announced by itself, from a live region and a status',
      (tester) async {
        for (final properties in [
          (String text) => SemanticsProperties(liveRegion: true, label: text),
          (String text) =>
              SemanticsProperties(role: SemanticsRole.status, label: text),
          // One that is not live says nothing by itself.
          (String text) => SemanticsProperties(label: text),
        ]) {
          final isLive =
              properties('').liveRegion ?? properties('').role != null;
          expect(
            await run(
              tester,
              (options, emit) =>
                  _node(properties(options['label'] as String? ?? 'At rest')),
              steps: [
                {
                  'set': {'label': 'Copied'},
                },
                {
                  'set': {'label': 'Copied twice'},
                },
              ],
              expect: {
                'announced': [
                  if (isLive) ...['Copied', 'Copied twice'],
                ],
              },
            ),
            isEmpty,
          );
        }
      },
    );

    testWidgets('a status that is busy says its text without the word for it', (
      tester,
    ) async {
      // Busy is a state, which Flutter has no other way to say, and no text.
      expect(
        await run(
          tester,
          (options, emit) => _node(
            SemanticsProperties(
              role: SemanticsRole.status,
              label: options['label'] as String? ?? 'At rest',
              value: 'Loading',
            ),
          ),
          steps: [
            {
              'set': {'label': 'Connecting'},
            },
          ],
          expect: {
            'announced': ['Connecting'],
            'access': {'role': 'status', 'name': 'Connecting', 'busy': true},
          },
        ),
        isEmpty,
      );
    });
  });
}
