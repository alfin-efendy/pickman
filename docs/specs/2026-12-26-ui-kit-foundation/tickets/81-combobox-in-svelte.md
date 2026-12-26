---
id: ui-kit-foundation/81
type: story
title: "Combobox in Svelte"
status: ready-for-agent
blocked_by: [78]
covers: [R18, R19, R20]
areas: [web/combobox, web/behavior/filter]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 81: Combobox in Svelte

## Outcome

A Svelte application finds one of many options by a part of its name with Combobox. The list gets shorter with each letter, and Enter takes the active row. Demo path: run `bun run gallery web combobox`, press the control, type "kes", and press Enter.

## Why

Model in S2 is a Combobox, because its names are long and alike. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Combobox. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `ListPanel` in the folder `shared` (from 78)
- `ListFrame` in the folder `shared` (from 78)
- `Input` from `@pickman/svelte/input` (from 54)
- `Rows` in the folder `shared` (from 65)
- `fold(text)` (from 06)
- `resultsText(words, count)`, in Rust `results_text(words, count)` (from 06)
- `announce(text, role)` in the folder `shared` (from 47)
- `fieldScope()` in the folder `shared` (from 23)
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times (from 60)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 84 and 88 build on it):
- `Combobox` from `@pickman/svelte/combobox`, with the options of its contract.
- `filterOptions(labels, typed)` in the behaviour layer of the web gives the labels that contain what was typed, in their order.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/combobox.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web combobox` without a difference.
- [ ] AC2 Given the eight models of S2, then the filter gives the six with "kes" for "KES", in their given order. "é" finds the same as "e", and an empty text finds all. Verify: unit tests of the filter.
- [ ] AC3 Given an open list before anything is typed, then all options show and the chosen row is active. Without a choice no row is active. The first letter makes the first match active. Verify: a browser test.
- [ ] AC4 Given a closed Combobox, when Tab gives it the focus, then its text is selected and its focus line shows. A letter, ArrowDown and a press each open the list. While it is open, a press on the text moves the caret, and only the chevron closes it. Verify: a browser test.
- [ ] AC5 Given a typed text, when Tab or a press elsewhere takes the focus away, then the list closes, the label of the chosen option is back, and `value` is unchanged. Verify: a browser test.
- [ ] AC6 Given letters alone, then no active descendant is announced. After an arrow key the active row is. The number of matches is announced once, 500 ms after the last letter, as "6 results", "1 result" or "No results". Verify: a browser test of the tree for screen readers.
- [ ] AC7 Given `filter` is no, when a letter is typed, `loading` turns on and other options arrive, then the list stays open and the typed text stays. The Spinner shows while it loads, and then all the new options. Verify: a browser test.
- [ ] AC8 Given a Combobox with a `name` in a form, then the form sends the value of the chosen option and never the typed text. Verify: a browser test.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/settings-desktop.png`, and the open list beside the one of Select, because no picture shows it. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Combobox use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- While an input method is composing, Enter ends the composition and chooses nothing.
- Home and End move the caret, not the active row. The arrow keys stop at both ends.
- Without a match, Enter and the arrow keys do nothing, and "No results" cannot be pressed.
- The application sets another `value`: the control shows its label, and no event fires.
- With `filter` on, `loading` empties the control as in a Select.
- The field keeps the focus while the pointer presses a row.
- On a screen whose main pointer is a finger, the typed text is 16, as in an Input.

## Scope

Owns: Combobox in Svelte, and the filter.
Touches shared: the web line of `platforms` in `design/components/combobox.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: several choices (decision D40), a clear button (decision D48) and free text (decision D49). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
