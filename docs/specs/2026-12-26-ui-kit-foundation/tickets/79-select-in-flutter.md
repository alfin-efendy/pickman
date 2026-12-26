---
id: ui-kit-foundation/79
type: story
title: "Select in Flutter"
status: ready-for-agent
blocked_by: [37, 48, 55, 66, 69]
covers: [R18, R19, R20, R21]
areas: [flutter/select, flutter/shared/list, flutter/shared/list-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 79: Select in Flutter

## Outcome

A Flutter application offers one choice of a few with Select. The list comes up as a card from the bottom, with the chosen row in view. Demo path: run `bun run gallery flutter select`, press the control, and choose a row in the card.

## Why

Text size in S1 and Provider in S2 are a Select, and Combobox uses its list. Spec: ui-kit-foundation R18, R19, R20, R21, and in components.md the sections 1 and 2 and the one on Select. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `TextFrame` in the folder `shared` (from 55)
- `Rows` in the folder `shared` (from 66)
- `typeAhead(labels, active, letters)` (from 66)
- `Exchange` in the folder `shared` (from 48)
- `Presence` (from 61)
- `BottomCard` in the folder `shared` (from 69)
- The sweep for leaks in `bun run check flutter` opens and closes the panel of every page whose contract has the option `open` 200 times (from 61)
- `CutText` in the folder `shared` (from 24)
- `FieldScope` in the folder `shared` (from 24)
- A control takes a `focusNode`, and `control` of a Label takes the same one (from 24)
- `PmSpinner` (from 17)
- `PmIcon(PmIcons.eye)` (from 11)
- `report(place, message)` in the folder `theme` (from 11)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 82, 84, 86 and 89 build on it):
- `PmSelect`, with the options of its contract.
- `ListCard` in the folder `shared` is the list of Select and Combobox: a card from the bottom with a title and the rows. It has a place between both for an Input.
- `ListFrame` in the folder `shared` is the closed control of Select and Combobox: the frame of an Input with the chevron or the Spinner at its end.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/select.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter select` without a difference.
- [ ] AC2 Given a press on the control, then a card rises from the bottom with the padding 8. Its first row holds the label in `subheading`, and the options follow. A drag on the list moves the card only while the list is at its top. Verify: widget tests.
- [ ] AC3 Given a key of a hardware keyboard that opens the list, then the card stands in its place in the first frame. Verify: a widget test.
- [ ] AC4 Given a field scope with a label, an error, `required` and `disabled`, then the closed control takes the label. It is announced with the rest, shows the line of an error, and is disabled. Verify: a widget test that sets the scope itself.
- [ ] AC5 Given 30 options with the twentieth chosen, when the list opens, then that row is in view and has the focus. PageUp moves ten rows back, and ArrowDown on the last row stays there. When the list closes, the control has the focus again. Verify: a widget test.
- [ ] AC6 Given a new choice, then its label enters from 8 below with opacity in `d200`, and the old one leaves in `d120`. Verify: a widget test at 0, 60 and 200 ms.
- [ ] AC7 Given `loading` that turns on, then a Spinner of 16 takes the place of the chevron, and the placeholder the place of the value. The control keeps its focus. Verify: a widget test.
- [ ] AC8 Given a label that is longer than the card is wide, then its row wraps, with 14 above and below the text. The closed control ends it with an ellipsis. Verify: a widget test in a narrow window.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-phone.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Select use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- An empty list opens and shows "No results". Enter does nothing there.
- A `value` that no option has: the placeholder shows, no value is announced, and development builds report it. Of two options with one `value` the first one counts, and that is reported too.
- Every key skips a disabled option, and so does type-ahead. The label of a group is no option.
- Under reduced motion the list or the card stands in its place at once, and its opacity still moves.
- An error that appears moves the closed control sideways once, as in an Input.
- Back closes the card without a change.

## Scope

Owns: Select in Flutter, and the list and the closed control that Combobox shares.
Touches shared: the Flutter line of `platforms` in `design/components/select.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: typing into the control (82), and a smaller size (decision D40). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- The closed control is a button with `expanded` and a value, because `SemanticsRole.comboBox` throws in debug builds.

## Open questions

None.
