---
id: ui-kit-foundation/92
type: story
title: "The tab Permissions and its Dialog in Flutter"
status: ready-for-agent
blocked_by: [86]
covers: [R27, S3, S4]
areas: [flutter/gallery/settings/permissions]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 92: The tab Permissions and its Dialog in Flutter

## Outcome

The tab Permissions shows what the agent may do without asking. A command can be added, edited, copied, removed and brought back, with the pointer and with the keyboard. Demo path: run `bun run gallery flutter settings`, open "Permissions", remove `bun test` in its menu, and press "Undo".

## Why

A list that changes shows whether focus, menus, toasts and a Dialog hold together. Spec: ui-kit-foundation R27, S3, S4. `mockups/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own (from 86)
- Each state of a screen in the spec is one test and one example of the page `settings`, both named after screen and state, such as `S1 Too long` (from 86)
- `PmDropdownMenu` (from 66)
- `PmDialog` (from 69)
- `PmToaster` and `PmToaster.of(context).toast(…)` (from 75)
- `PmCheckbox` (from 45)
- `PmRadioGroup` (from 45)
- `PmBadge` (from 48)
- `PmField` (from 58)
- `PmInput` (from 55)
- `PmCard` (from 51)
- `PmTypography` (from 51)
- `PmButton` (from 24)
- `tools/pictures/flutter.ts` (from 20)

Produces: nothing that another ticket builds on.

## Acceptance criteria

- [ ] AC1 Given the tab opens, then it shows every text, value and order of S3. The menu Button of a row and its menu are called "Actions for git status", with the command of the row. The menu holds the rows, the icons and the separator of S3 and stands at the end of its Button. Verify: the test `S3 Default`.
- [ ] AC2 Given any window, then the parts of a row stand 12 apart, and 16 stand between the rows. Verify: a widget test.
- [ ] AC3 Given the last command is removed, then the card says "None yet. The agent asks before every command." Verify: the test `S3 Empty`.
- [ ] AC4 Given the long command, then it wraps, its Badge stands 6 below it, and its menu Button stays at the end. Verify: the test `S3 Long command`.
- [ ] AC5 Given "Remove" on the second row, then the row is gone, a success toast says "Command removed", and the focus is on the menu Button of the row that took its place. "Undo" brings the row back to its place, and its menu Button gets the focus. Verify: the tests `S3 Keyboard remove` and `S3 Keyboard undo`.
- [ ] AC6 Given "Copy", then the clipboard holds the command, and a success toast says "Command copied". Verify: a widget test.
- [ ] AC7 Given "Add command", then S4 opens with every text, value and order of S4 and an empty field, and the card has the focus. Enter in the field adds the command at the end of the list, without the spaces at its two ends, and closes the Dialog. Verify: the tests `S4 Add` and `S4 Keyboard enter`.
- [ ] AC8 Given "Edit", then the Dialog says "Edit command", holds the values of the row, and its action says "Save command". The row keeps its place, and its menu Button gets the focus. Verify: the tests `S4 Edit` and `S4 Keyboard edit`.
- [ ] AC9 Given the action without a command, then "Enter a command." shows. Given a command that another row has with the same place, then "This command is already on the list." shows. Both times the field has the focus. Verify: the tests `S4 Empty` and `S4 Twice`.
- [ ] AC10 Given Escape or "Cancel", then the Dialog closes, the list is as before, and the focus is on what opened it. Verify: the test `S4 Keyboard cancel`.
- [ ] AC11 Given a command that starts with the word `rm`, `del` or `rmdir`, in capitals or not, then its Badge says "Deletes files" in `warning`. `rmate notes.txt` keeps its place as its Badge. Verify: a unit test of the rule.
- [ ] AC12 Given the pictures of each state of S3 and S4, in light and in dark, then each was looked at beside `mockups/settings-phone.png`, and the menu, the toast and the Dialog beside `mockups/panels-phone.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC13 The styles of the screen use only `DESIGN.md` tokens and the sizes that S3 and S4 name: no other literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The page `settings` of the gallery, driven as a user drives it: widget tests under the names of the criteria.

## Edge cases to pin

- The same command was added again with the same place before "Undo" is pressed: nothing is added.
- Two rows are removed and both are brought back: each comes to its old place among the rows that are there.
- The last row is removed: the focus goes to the row before it. The only row is removed: it goes to "Add command".
- "Edit" without a change saves without an error, because the row itself does not count as another one.
- One command may stand on the list twice, once for each place.
- JetBrains Mono joins signs such as `--` or `!=` into one. A command shows each sign as it was typed.

## Scope

Owns: the tab Permissions, its list and its Dialog.
Touches shared: a component on this platform, where the screen shows a mistake in it.
Out of scope: running a command or keeping the list, and the other two tabs (86 and 89).

## Open questions

None.
