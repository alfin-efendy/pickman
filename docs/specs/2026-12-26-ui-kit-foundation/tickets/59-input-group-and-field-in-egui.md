---
id: ui-kit-foundation/59
type: story
title: "Input Group and Field in egui"
status: done
blocked_by: [46, 49, 56]
covers: [R18, R19, R20]
areas: [egui/input-group, egui/field, egui/shared/field-error]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 59: Input Group and Field in egui

## Outcome

An egui application ties a label, a control, a help text and an error together with Field. With Input Group it puts texts, icons and buttons into the frame of an Input. Demo path: run `bun run gallery egui field`, leave the field "Daily limit" empty, and read the error in place of the description.

## Why

Every form of the settings screen is made of fields, and its key and its limit are Input Groups. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Input Group and Field. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json` (from 34)
- `text_frame(ui, state, draw)` in the module `shared` (from 56)
- `InputGroupScope::of(ui)` in the module `shared` (from 56)
- `Input::new(&mut value)` (from 56)
- `Textarea::new(&mut value)` (from 56)
- `RadioGroup::new(items, &mut value)` (from 46)
- `Checkbox::new(label, &mut checked)` (from 46)
- `Label::new(text)` (from 46)
- `Toggle::new(label, &mut pressed)` (from 40)
- `ToggleGroup::new(items, &mut value)` (from 40)
- `Button::new(label)` (from 25)
- `Switch::new(label, &mut checked)` (from 25)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one (from 25)
- `announce(ctx, text, role)` in the module `shared` (from 49)
- `digits(ui, text, style)` in the module `shared` (from 49)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 6 tickets build on it):
- `InputGroup::new()`, with the options of its contract.
- `Field::new(label)`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/input-group.json` and `design/components/field.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui input-group` and `bun run pictures egui field` without a difference.
- [ ] AC2 Given an Input Group, when its Input has the focus, then the frame shows the focus line. When a Button inside has the focus, then the Button shows its own line and the frame does not. Verify: a test with the harness.
- [ ] AC3 Given an end that holds Buttons, then it has the padding 4 and a gap of 4. Given an end with a text or an icon, then it has 16 and a gap of 8. Verify: a test with the harness that compares the places.
- [ ] AC4 Given a disabled Input in an Input Group, then its Buttons do nothing, and the whole frame is drawn at `opacity.disabled` once. Verify: a test with the harness.
- [ ] AC5 Given a Field with a Radio Group, a Toggle Group, an Input and a Textarea in turn, then the control is announced with the label of the Field. A Checkbox, a Switch and a Toggle keep their own label. Verify: a test with the harness of the tree for screen readers.
- [ ] AC6 Given an error that appears, then it enters with opacity and from 4 above in `d200` on `out`, and takes the place of the description. When it goes, the description is back in the next frame. Verify: a test with the harness at 0, 100 and 200 ms.
- [ ] AC7 Given a Field with an error around a Switch, a Toggle or a Toggle Group, then the control is announced as invalid and looks as before. Verify: a test with the harness.
- [ ] AC8 Given an error that appears while the focus goes to the control, then it is announced once, with the control. Without the focus it is announced once by itself, with the role status. Verify: a test with the harness.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Input Group and Field use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- A disabled Field dims once: what stands inside is not dimmed a second time.
- Around a Radio Group the gap is 12, around every other control 6.
- The description is "139 of 2,000 characters": it changes while the user types, its digits have equal width, and it is not announced again at every letter.
- A Field inside a Dialog and one in a Card look the same.
- Several fields stand 20 apart because the application stacks them. Field adds no distance of its own.
- The name of the Field reaches the control before AccessKit gets it, in the same frame.

## Scope

Owns: Input Group and Field in egui, and what a Field gives to its control.
Touches shared: the egui line of `platforms` in `design/components/input-group.json` and `design/components/field.json`, the generated files, and the shared part that hands on what a Field gives. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: checking a value, and stacking several fields. The controls read what a Field gives already. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
