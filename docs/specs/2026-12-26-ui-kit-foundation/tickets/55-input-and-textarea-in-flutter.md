---
id: ui-kit-foundation/55
type: story
title: "Input and Textarea in Flutter"
status: done
blocked_by: [34]
covers: [R18, R19, R20]
areas: [flutter/input, flutter/textarea, flutter/shared/text-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 55: Input and Textarea in Flutter

## Outcome

A Flutter application takes text in one line with Input and in several with Textarea. The frame shows pointer, focus and error, and a Textarea grows with its text. Demo path: run `bun run gallery flutter textarea`, type nine lines, and watch it grow until the eighth.

## Why

S1, S2 and S4 ask for text, and Select and Combobox use the same frame. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Input and Textarea. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json` (from 34)
- `FieldScope` in the folder `shared` (from 24)
- A control takes a `focusNode`, and `control` of a Label takes the same one (from 24)
- `report(place, message)` in the folder `theme` (from 11)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 9 tickets build on it):
- `PmInput`, with the options of its contract.
- `PmTextarea`, with the options of its contract.
- `TextFrame` in the folder `shared` draws the frame of a text field with its states and moves it sideways once when an error appears.
- `InputGroupScope` in the folder `shared` tells an Input that an Input Group stands around it. The Input then draws no frame and no padding and does not move at an error. It hands its focus, its error and `disabled` to the group.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/input.json` and `design/components/textarea.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter input` and `bun run pictures flutter textarea` without a difference.
- [ ] AC2 Given an Input at rest, under the pointer, with the focus, with an error, and with both, then line, width and ring are those of the section Input in `components.md`. The focus line also shows after a click. Verify: a widget test for the five states.
- [ ] AC3 Given an error that appears, then the control passes the places 0, −6, 6, −4, 4, −2 and 0 in 450 ms. Another text of the same error does not repeat it, and under reduced motion the control stands still. Verify: a widget test at the seven moments.
- [ ] AC4 Given a Textarea, then it is two rows high when it is empty, 20 higher with the third line, and as high as eight rows with the ninth, which it reaches by scrolling. Verify: a widget test.
- [ ] AC5 Given a text that an input method is still composing, when Enter ends the composition, then `onSubmit` does not fire. The next Enter fires it once. Verify: a widget test with a composition.
- [ ] AC6 Given each `kind`, then the on-screen keyboard is the one for it. `decimal` keeps "1,5" as it was typed. Verify: a widget test that reads the request to the keyboard.
- [ ] AC7 Given `password`, then the letters show as dots, and the keyboard neither corrects nor suggests. The semantics have the flag `obscured` and not the text. Verify: a widget test.
- [ ] AC8 Given a field scope with a label, an error, `required` and `disabled`, then an Input and a Textarea take the label. They are announced with the rest, show the look of an error, and are disabled. Verify: a widget test that sets the scope itself.
- [ ] AC9 Given an input group scope around an Input, then the Input draws no frame and no padding and does not move at an error. The scope gets its focus, its error and `disabled`. Verify: a widget test that sets the scope itself.
- [ ] AC10 Given a tap, then the caret stands where the finger was, in `foreground`, and a selected text has the ground `selection`. Verify: a widget test.
- [ ] AC11 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC12 The styles of Input and Textarea use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- `readOnly`: the text can be selected and copied, the caret moves, and nothing changes.
- The application sets another `value` while the user types: the field shows it, and no event fires.
- A pasted text with line ends goes into an Input without them.
- Tab in a Textarea goes to the next control.
- `EditableText` shows no handles and no toolbar by itself. They come in 63, and until then a long press selects a word without them.

## Scope

Owns: Input and Textarea in Flutter, and the frame of a text field.
Touches shared: the Flutter line of `platforms` in `design/components/input.json` and `design/components/textarea.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: content in front of or behind the text (58), and checking a value, which the application does. `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- What a text field needs beside `EditableText` stands in `research/flutter-native.md`, row "Text field".

## Open questions

None.
