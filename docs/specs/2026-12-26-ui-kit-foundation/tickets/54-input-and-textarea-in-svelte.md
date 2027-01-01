---
id: ui-kit-foundation/54
type: story
title: "Input and Textarea in Svelte"
status: done
blocked_by: [34]
covers: [R18, R19, R20]
areas: [web/input, web/textarea, web/shared/text-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 54: Input and Textarea in Svelte

## Outcome

A Svelte application takes text in one line with Input and in several with Textarea. The frame shows pointer, focus and error, and a Textarea grows with its text. Demo path: run `bun run gallery web textarea`, type nine lines, and watch it grow until the eighth.

## Why

S1, S2 and S4 ask for text, and Select and Combobox use the same frame. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Input and Textarea. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json` (from 34)
- `fieldScope()` in the folder `shared` (from 23)
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one (from 23)
- `report(place, message)` in the folder `theme` (from 10)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 8 tickets build on it):
- `Input` from `@pickman/svelte/input`, with the options of its contract.
- `Textarea` from `@pickman/svelte/textarea`, with the options of its contract.
- `TextFrame` in the folder `shared` draws the frame of a text field with its states and moves it sideways once when an error appears.
- `inputGroupScope()` in the folder `shared` tells an Input that an Input Group stands around it. The Input then draws no frame and no padding and does not move at an error. It hands its focus, its error and `disabled` to the group.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/input.json` and `design/components/textarea.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web input` and `bun run pictures web textarea` without a difference.
- [ ] AC2 Given an Input at rest, under the pointer, with the focus, with an error, and with both, then line, width and ring are those of the section Input in `components.md`. The focus line also shows after a click. Verify: a browser test for the five states.
- [ ] AC3 Given an error that appears, then the control passes the places 0, −6, 6, −4, 4, −2 and 0 in 450 ms. Another text of the same error does not repeat it, and under reduced motion the control stands still. Verify: a browser test at the seven moments.
- [ ] AC4 Given a Textarea, then it is two rows high when it is empty, 20 higher with the third line, and as high as eight rows with the ninth, which it reaches by scrolling. Verify: a browser test.
- [ ] AC5 Given a text that an input method is still composing, when Enter ends the composition, then `onSubmit` does not fire. The next Enter fires it once. Verify: a browser test with a composition.
- [ ] AC6 Given each `kind`, then `inputmode` asks for the on-screen keyboard for it. Only `password` has a `type` of its own, and the others stay text fields. "1,5" stays as it was typed, and a form sends a wrong address without a message of the browser. Verify: a browser test that reads the attributes, and one with a form.
- [ ] AC7 Given a field scope with a label, an error, `required` and `disabled`, then an Input and a Textarea take the label. They are announced with the rest, show the look of an error, and are disabled. Verify: a browser test that sets the scope itself.
- [ ] AC8 Given an input group scope around an Input, then the Input draws no frame and no padding and does not move at an error. The scope gets its focus, its error and `disabled`. Verify: a browser test that sets the scope itself.
- [ ] AC9 Given a device whose main pointer is a finger, then the text is 16 on a line of 24, also with `mono`. Verify: a browser test with a touch screen.
- [ ] AC10 Given an Input and a Textarea with a `name` in a form, then the form sends their texts, and a reset brings back the first ones. Verify: a browser test.
- [ ] AC11 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC12 The styles of Input and Textarea use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- `readOnly`: the text can be selected and copied, the caret moves, and nothing changes.
- The application sets another `value` while the user types: the field shows it, and no event fires.
- A pasted text with line ends goes into an Input without them.
- Tab in a Textarea goes to the next control.
- `field-sizing` is younger than the oldest browser of the kit, so a Textarea needs a second way to grow.
- The placeholder is not announced as the name.

## Scope

Owns: Input and Textarea in Svelte, and the frame of a text field.
Touches shared: the web line of `platforms` in `design/components/input.json` and `design/components/textarea.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: content in front of or behind the text (57), and checking a value, which the application does. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
