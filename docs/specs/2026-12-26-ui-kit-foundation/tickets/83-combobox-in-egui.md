---
id: ui-kit-foundation/83
type: story
title: "Combobox in egui"
status: ready-for-agent
blocked_by: [80]
covers: [R18, R19, R20]
areas: [egui/combobox, egui/behavior/filter]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 83: Combobox in egui

## Outcome

An egui application finds one of many options by a part of its name with Combobox. The list gets shorter with each letter, and Enter takes the active row. Demo path: run `bun run gallery egui combobox`, press the control, type "kes", and press Enter.

## Why

Model in S2 is a Combobox, because its names are long and alike. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Combobox. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `list_panel(ui, trigger, id, options, draw)` in the module `shared` (from 80)
- `list_frame(ui, id, state, draw)` in the module `shared` (from 80)
- `Input::new(&mut value)` (from 56)
- `rows(ui, id, entries, active, draw)` in the module `shared` (from 67)
- `fold(text)` (from 06)
- `resultsText(words, count)`, in Rust `results_text(words, count)` (from 06)
- `announce(ctx, text, role)` in the module `shared` (from 49)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- The sweep for leaks in `bun run check rust` opens and closes the panel of every page whose contract has the option `open` 200 times (from 62)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 84 and 90 build on it):
- `Combobox::new(options, &mut value)`, with the options of its contract.
- `filter_options(labels, typed)` in the crate `pickman-behavior` gives the labels that contain what was typed, in their order.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/combobox.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui combobox` without a difference.
- [ ] AC2 Given the eight models of S2, then the filter gives the six with "kes" for "KES", in their given order. "é" finds the same as "e", and an empty text finds all. Verify: unit tests of the filter.
- [ ] AC3 Given an open list before anything is typed, then all options show and the chosen row is active. Without a choice no row is active. The first letter makes the first match active. Verify: a test with the harness.
- [ ] AC4 Given a closed Combobox, when Tab gives it the focus, then its text is selected and its focus line shows. A letter, ArrowDown and a press each open the list. While it is open, a press on the text moves the caret, and only the chevron closes it. Verify: a test with the harness.
- [ ] AC5 Given a typed text, when Tab or a press elsewhere takes the focus away, then the list closes, the label of the chosen option is back, and `value` is unchanged. Verify: a test with the harness.
- [ ] AC6 Given letters alone, then no active descendant is announced. After an arrow key the active row is. The number of matches is announced once, 500 ms after the last letter, as "6 results", "1 result" or "No results". Verify: a test with the harness of the tree for screen readers.
- [ ] AC7 Given `filter` is no, when a letter is typed, `loading` turns on and other options arrive, then the list stays open and the typed text stays. The Spinner shows while it loads, and then all the new options. Verify: a test with the harness.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/settings-desktop.png`, and the open list beside the one of Select, because no picture shows it. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Combobox use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- While an input method is composing, Enter ends the composition and chooses nothing.
- Home and End move the caret, not the active row. The arrow keys stop at both ends.
- Without a match, Enter and the arrow keys do nothing, and "No results" cannot be pressed.
- The application sets another `value`: the control shows its label, and no event fires.
- With `filter` on, `loading` empties the control as in a Select.
- A text field of egui takes Enter, Escape and the arrow keys for itself, so the list has to get them first.

## Scope

Owns: Combobox in egui, and the filter.
Touches shared: the egui line of `platforms` in `design/components/combobox.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: several choices (decision D40), a clear button (decision D48) and free text (decision D49). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
