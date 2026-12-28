---
id: ui-kit-foundation/25
type: story
title: "Button and Switch work in egui as their contracts say"
status: done
blocked_by: [21, 22]
covers: [R18, R19, R20]
areas: [egui/button, egui/switch, egui/shared/press, egui/shared/cut-text, egui/shared/field-scope]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 25: Button and Switch work in egui as their contracts say

## Outcome

An egui application uses Button and Switch by mouse and by keyboard, in every variant and size. Demo path: run `bun run gallery egui button`, press each Button with the mouse and with Enter, then open the page `switch` and turn a Switch on with Space.

## Why

These two carry the states, the press and the focus line that every later control uses. Spec: ui-kit-foundation R18, R19, R20. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `report(ctx, place, message)` in the module `theme` (from 12)
- The runner of egui runs every case of every contract with `"egui": true` in `bun run check rust` (from 18)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `Spinner` (from 18)
- The sweeps of egui in `bun run check rust` go over every page of the gallery: rest and a zoom factor of 2 (from 21)
- `tools/pictures/egui.ts` (from 21)
- `docs/components/<component>.md` (from 22)

Produces (exact, because 19 tickets build on it):
- `Button::new(label)`, with the options of its contract. The answer of `show(ui)` has `pressed()`.
- `Switch::new(label, &mut checked)`, with the options of its contract. The answer of `show(ui)` has `changed()`.
- `pressable(ui, id, rect, options)` in the module `shared` gives a part the states hover, pressed and focus of section 1 of `components.md`. It also gives the press on letting go inside, the press scale and a press area of at least 24 by 24.
- `cut_text(ui, text, style, width)` in the module `shared` ends a one-line text with an ellipsis and knows whether it is cut. 73 adds the Tooltip there, for every component at once.
- `FieldScope::of(ui)` in the module `shared` gives a control what a Field around it sets: label, description, error, `required` and `disabled`. Without a Field it is empty. A control that is disabled from there does not dim itself, because the Field dims once.
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one, so a Label can stand before its control.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `button.json` and `switch.json`, when `bun run check rust` runs, then every case of both contracts passes, the sweeps find no fault on both pages, and both have accepted pictures of every example and an example on their documentation page. Verify: the output of the command, and `bun run pictures egui button` and `bun run pictures egui switch`.
- [ ] AC2 Given a mouse that leaves the pressed Button before it lets go, then nothing is pressed. Given Enter, then the Button is pressed on the way down of the key. Verify: tests with the harness.
- [ ] AC3 Given a click with the mouse, then no focus line shows. Given Tab, then the line in `ring` is 2 wide, stands 2 outside the edge and has the radius of the part plus 4. Verify: a test with the harness.
- [ ] AC4 Given a pressed Button, then fill, line and label shrink together to 0.97, and the room that it takes in the layout stays the same. Verify: a test that compares the rectangles.
- [ ] AC5 Given `loading` that turns on, then the Spinner grows from no width on the spring `swap` and the label moves with it. The Button keeps its focus and is announced as busy. Verify: a test at one step and at the end.
- [ ] AC6 Given a label that is too long for its room, then it ends with an ellipsis, and AccessKit holds the whole text. Verify: a test in a narrow parent.
- [ ] AC7 Given a field scope with a label, a description, an error, `required` and `disabled`, then the Switch keeps its own label. It is announced with the rest and is disabled, and the error does not change its look. Verify: a test with the harness that sets the scope itself.
- [ ] AC8 The styles of Button and Switch use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the two contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- egui moves the focus to the nearest control with the arrow keys. In a Button and a Switch they do nothing.
- A Switch that is pressed twice within 50 ms ends where the last press says, and its thumb turns round on its way.
- Enter counts as a click in egui, but a Switch must ignore it.
- A Button of an icon size without an `icon` is reported in debug builds.

## Scope

Owns: Button, Switch and the shared parts of a control for egui.
Touches shared: `button.json` and `switch.json` (the line of egui), and the generated files.
Out of scope: the Tooltip of a cut text (73), Field itself (59), and any change to an approved value. When a case cannot pass unchanged, the ticket stops and says so, because the user then decides (Rollout, gate after step 1).

## Hints (may be stale)

- `with_visual_transform` stretches the images of the letters, so a text is a little softer while it is pressed.
- Fill and line are two shapes: in one shape the page shows through a line with alpha.

## Open questions

None.
