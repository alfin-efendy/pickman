---
id: ui-kit-foundation/56
type: story
title: "Input and Textarea in egui"
status: done
blocked_by: [34]
covers: [R18, R19, R20]
areas: [egui/input, egui/textarea, egui/shared/text-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 56: Input and Textarea in egui

## Outcome

An egui application takes text in one line with Input and in several with Textarea. The frame shows pointer, focus and error, and a Textarea grows with its text. Demo path: run `bun run gallery egui textarea`, type nine lines, and watch it grow until the eighth.

## Why

S1, S2 and S4 ask for text, and Select and Combobox use the same frame. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Input and Textarea. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json` (from 34)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one (from 25)
- `report(ctx, place, message)` in the module `theme` (from 12)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 8 tickets build on it):
- `Input::new(&mut value)`, with the options of its contract.
- `Textarea::new(&mut value)`, with the options of its contract.
- `text_frame(ui, state, draw)` in the module `shared` draws the frame of a text field with its states and moves it sideways once when an error appears.
- `InputGroupScope::of(ui)` in the module `shared` tells an Input that an Input Group stands around it. The Input then draws no frame and no padding and does not move at an error. It hands its focus, its error and `disabled` to the group.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/input.json` and `design/components/textarea.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui input` and `bun run pictures egui textarea` without a difference.
- [ ] AC2 Given an Input at rest, under the pointer, with the focus, with an error, and with both, then line, width and ring are those of the section Input in `components.md`. The focus line also shows after a click. Verify: a test with the harness for the five states.
- [ ] AC3 Given an error that appears, then the control passes the places 0, −6, 6, −4, 4, −2 and 0 in 450 ms. Another text of the same error does not repeat it, and under reduced motion the control stands still. Verify: a test with the harness at the seven moments.
- [ ] AC4 Given a Textarea, then it is two rows high when it is empty, 20 higher with the third line, and as high as eight rows with the ninth, which it reaches by scrolling. Verify: a test with the harness.
- [ ] AC5 Given a text that an input method is still composing, when Enter ends the composition, then `onSubmit` does not fire. The next Enter fires it once. Verify: a test with the harness with a composition.
- [ ] AC6 Given `password`, then the letters show as dots, and AccessKit announces a password field without its text. Verify: a test with the harness.
- [ ] AC7 Given a field scope with a label, an error, `required` and `disabled`, then an Input and a Textarea take the label. They are announced with the rest, show the look of an error, and are disabled. Verify: a test with the harness that sets the scope itself.
- [ ] AC8 Given an input group scope around an Input, then the Input draws no frame and no padding and does not move at an error. The scope gets its focus, its error and `disabled`. Verify: a test with the harness that sets the scope itself.
- [ ] AC9 Given an application with its own colours for a selection, then a text field of the kit shows `selection`, and the style of the application is unchanged. Verify: a test that compares the style before and after.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Input and Textarea use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- `readOnly`: the text can be selected and copied, the caret moves, and nothing changes.
- The application sets another `value` while the user types: the field shows it, and no event fires.
- A pasted text with line ends goes into an Input without them.
- Tab in a Textarea goes to the next control.
- The caret blinks and asks for frames. The sweep for rest leaves it out, but nothing else may ask.

## Scope

Owns: Input and Textarea in egui, and the frame of a text field.
Touches shared: the egui line of `platforms` in `design/components/input.json` and `design/components/textarea.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: content in front of or behind the text (59), and checking a value, which the application does. `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- `TextEdit` takes a frame, a margin, colours and a font. The colours of the caret and the selection come from `Visuals`, so they are set for this one widget only.

## Open questions

None.
