---
id: ui-kit-foundation/82
type: story
title: "Combobox in Flutter"
status: ready-for-agent
blocked_by: [79]
covers: [R18, R19, R20, R21]
areas: [flutter/combobox, flutter/behavior/filter]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 82: Combobox in Flutter

## Outcome

A Flutter application finds one of many options by a part of its name with Combobox. The list gets shorter with each letter, and Enter takes the active row. Demo path: run `bun run gallery flutter combobox`, press the control, type "kes" in the card, and press Enter.

## Why

Model in S2 is a Combobox, because its names are long and alike. Spec: ui-kit-foundation R18, R19, R20, R21, and in components.md the sections 1 and 2 and the one on Combobox. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `ListCard` in the folder `shared` (from 79)
- `ListFrame` in the folder `shared` (from 79)
- `PmInput` (from 55)
- `Rows` in the folder `shared` (from 66)
- `fold(text)` (from 06)
- `resultsText(words, count)`, in Rust `results_text(words, count)` (from 06)
- `announce(text, role)` in the folder `shared` (from 48)
- `FieldScope` in the folder `shared` (from 24)
- The sweep for leaks in `bun run check flutter` opens and closes the panel of every page whose contract has the option `open` 200 times (from 61)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 84 and 89 build on it):
- `PmCombobox`, with the options of its contract.
- `filterOptions(labels, typed)` in the behaviour layer of Flutter gives the labels that contain what was typed, in their order.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/combobox.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter combobox` without a difference.
- [ ] AC2 Given the eight models of S2, then the filter gives the six with "kes" for "KES", in their given order. "é" finds the same as "e", and an empty text finds all. Verify: unit tests of the filter.
- [ ] AC3 Given an open list before anything is typed, then all options show and the chosen row is active. Without a choice no row is active. The first letter makes the first match active. Verify: a widget test.
- [ ] AC4 Given a press on the closed control, then the card has the label as its title, then an Input, then the list. The Input has the focus and holds the label of the chosen option, all of it selected. When a key of a hardware keyboard opens it, the card stands in its place in the first frame. Verify: a widget test for both.
- [ ] AC5 Given a card that opened with eight options, when a word leaves one of them, then the card keeps its height. It stands above the on-screen keyboard. Verify: a widget test with an inset.
- [ ] AC6 Given a typed text, when the card is closed with Back, by a drag or by a press on the scrim, then the control shows the label of the chosen option, and `value` is unchanged. Verify: one widget test for each.
- [ ] AC7 Given letters alone, then no row is announced. After an arrow key the label of the active row is announced by itself, and the focus stays in the Input. The number of matches is announced once, 500 ms after the last letter, as "6 results", "1 result" or "No results". Verify: a widget test that reads what is announced.
- [ ] AC8 Given `filter` is no, when a letter is typed, `loading` turns on and other options arrive, then the list stays open and the typed text stays. The Spinner shows while it loads, and then all the new options. Verify: a widget test.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/settings-phone.png`, and the open list beside the one of Select, because no picture shows it. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Combobox use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- While an input method is composing, Enter ends the composition and chooses nothing.
- Home and End move the caret, not the active row. The arrow keys stop at both ends.
- Without a match, Enter and the arrow keys do nothing, and "No results" cannot be pressed.
- The application sets another `value`: the control shows its label, and no event fires.
- With `filter` on, `loading` empties the control as in a Select.
- The action key of the on-screen keyboard does what Enter does.
- Flutter has no active descendant. The contract names what it does in its place under `differences`.

## Scope

Owns: Combobox in Flutter, and the filter.
Touches shared: the Flutter line of `platforms` in `design/components/combobox.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: several choices (decision D40), a clear button (decision D48) and free text (decision D49). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
