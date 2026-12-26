---
id: ui-kit-foundation/40
type: story
title: "Toggle and Toggle Group in egui"
status: ready-for-agent
blocked_by: [31]
covers: [R18, R19, R20]
areas: [egui/toggle, egui/toggle-group, egui/behavior/group, egui/shared/pill, egui/shared/scroll-row]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 40: Toggle and Toggle Group in egui

## Outcome

An egui application uses Toggle for a button that stays on, and Toggle Group for a row of options that share one pill. The pill glides to the chosen option, and the text changes its colour exactly at its edge. Demo path: run `bun run gallery egui toggle-group`, press "Dark", then ArrowRight, and watch the pill.

## Why

Theme in S1 is a Toggle Group, and Tabs reuses the pill and the keys of the group. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Toggle and Toggle Group. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json` (from 31)
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json` (from 31)
- `pressable(ui, id, rect, options)` in the module `shared` (from 25)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one (from 25)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `report(ctx, place, message)` in the module `theme` (from 12)
- `springAt(spring, start, ms)`, in Rust `spring_at(spring, start, ms)` (from 07)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `Toggle::new(label, &mut pressed)`, with the options of its contract.
- `ToggleGroup::new(items, &mut value)`, with the options of its contract.
- `next_in_group(entries, active, key, options)` in the crate `pickman-behavior` gives the entry that a key leads to. `options` holds `direction` (`Row`, `Column` or `Both`) and `wraps`. Disabled entries are skipped.
- `pill(ui, id, target, draw)` in the module `shared` stands behind the chosen entry of a row, glides on `pill`, and draws the text inside it in a second colour.
- `scroll_row(ui, id, active, draw)` in the module `shared` scrolls a row sideways when it does not fit and keeps one entry in view.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/toggle.json` and `design/components/toggle-group.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui toggle` and `bun run pictures egui toggle-group` without a difference.
- [ ] AC2 Given one choice, when it goes from the first item to the third, then the pill travels on the spring `pill`. At 100 ms the text inside the pill has `primary.on`, and the text outside it has the colour of an item that is not chosen. Verify: a test with the harness at 0, 100 and 600 ms.
- [ ] AC3 Given nothing is chosen, when an item is chosen, then the pill fades in at that item in `d160` and does not glide. Verify: a test with the harness.
- [ ] AC4 Given `multiple`, then every chosen item has a pill of its own that fades in and out in `d160`. `value` lists the items in the order of `items`, not in the order of the presses. Verify: a test with the harness.
- [ ] AC5 Given reduced motion, then the pill stands at the new item in the next frame. Verify: a test with the harness.
- [ ] AC6 Given a room that is narrower than the items, then the list scrolls sideways, and the item with the focus is in view. Its focus line lies outside the list and is not cut off. Verify: a test with the harness with a narrow parent, and a picture.
- [ ] AC7 Given a field scope with a label, an error and `disabled`, then a Toggle Group takes the label and a Toggle keeps its own. Both are announced with the error and as invalid, and both are disabled. Neither looks different because of the error. Verify: a test with the harness that sets the scope itself.
- [ ] AC8 Given the keys of a group in a row and in a column, with `loop` and without, then the unit gives the next entry, skips disabled ones, and answers Home and End. Verify: unit tests of the group.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Toggle and Toggle Group use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- With several choices, Tab lands on the item that had the focus last, else on the first chosen one, else on the first.
- All items are disabled: Tab skips the group.
- The width of the window changes: the pill stays with its item and does not glide.
- With `stretch` all items are equally wide, also with labels of different length.
- A `value` that no item has, two items with one `value`, and `labelHidden` without an `icon` are reported in development builds.
- egui clips to straight edges only, so the text changes its colour at a straight line through the round end of the pill.

## Scope

Owns: Toggle and Toggle Group in egui, the group, the pill and the row that scrolls.
Touches shared: the egui line of `platforms` in `design/components/toggle.json` and `design/components/toggle-group.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: Tabs (43) and the Tooltip of a cut text (73). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- Reserve the shape of the pill first and fill it in after the items have their places (`research/egui-native.md`).

## Open questions

None.
