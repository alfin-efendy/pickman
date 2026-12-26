---
id: ui-kit-foundation/80
type: story
title: "Select in egui"
status: ready-for-agent
blocked_by: [37, 49, 56, 67, 73]
covers: [R18, R19, R20]
areas: [egui/select, egui/shared/list, egui/shared/list-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 80: Select in egui

## Outcome

An egui application offers one choice of a few with Select. The list unrolls out of its trigger, shows the chosen row and rolls up again. Arrow keys and letters lead through it. Demo path: run `bun run gallery egui select`, press the trigger, and watch the list unroll. Then press "l" on the closed Select.

## Why

Text size in S1 and Provider in S2 are a Select, and Combobox uses its list. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Select. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `text_frame(ui, state, draw)` in the module `shared` (from 56)
- `rows(ui, id, entries, active, draw)` in the module `shared` (from 67)
- `type_ahead(labels, active, letters)` (from 67)
- `exchange(ui, id, key, draw)` in the module `shared` (from 49)
- `Presence` (from 62)
- `panel(ctx, id, options, draw)` in the module `shared` (from 62)
- `place_panel(trigger, panel, window, side, align)` (from 62)
- The sweep for leaks in `bun run check rust` opens and closes the panel of every page whose contract has the option `open` 200 times (from 62)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one (from 25)
- `Spinner` (from 18)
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

Produces (exact, because 83, 84, 87 and 90 build on it):
- `Select::new(options, &mut value)`, with the options of its contract.
- `list_panel(ui, trigger, id, options, draw)` in the module `shared` is the list of Select and Combobox: it unrolls out of its trigger, rolls up again and holds the rows.
- `list_frame(ui, id, state, draw)` in the module `shared` is the closed control of Select and Combobox: the frame of an Input with the chevron or the Spinner at its end. Its corners follow the list.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/select.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui select` without a difference.
- [ ] AC2 Given a press on the trigger, then the list unrolls on `unroll`. At a progress of 0, 0.12, 0.2, 0.4 and 1 its height, its opacity, its distance and the four corners at the gap have the values of the section Select in `components.md`. At the end the chevron has turned by 180 degrees. Verify: a test with the harness at the five moments.
- [ ] AC3 Given an open list that closes, then it goes the same way back in `d160` on `out`. Given a list that a key opens, then it stands complete in the first frame. Verify: a test with the harness.
- [ ] AC4 Given a field scope with a label, an error, `required` and `disabled`, then the closed control takes the label. It is announced with the rest, shows the line of an error, and is disabled. Verify: a test with the harness that sets the scope itself.
- [ ] AC5 Given 30 options with the twentieth chosen, when the list opens, then that row is in view and has the focus. PageUp moves ten rows back, and ArrowDown on the last row stays there. When the list closes, the control has the focus again. Verify: a test with the harness.
- [ ] AC6 Given a new choice, then its label enters from 8 below with opacity in `d200`, and the old one leaves in `d120`. Verify: a test with the harness at 0, 60 and 200 ms.
- [ ] AC7 Given `loading` that turns on, then a Spinner of 16 takes the place of the chevron, and the placeholder the place of the value. The control keeps its focus. Verify: a test with the harness.
- [ ] AC8 Given a label that is longer than the list is wide, then its row wraps, with 6 above and below the text. The closed control ends it with an ellipsis and shows it whole as a Tooltip. Verify: a test with the harness in a narrow parent.
- [ ] AC9 Given a list of three options that opens again with nine, then all nine are drawn in full height. Verify: a test that opens it twice (egui issue 5225).
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Select use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- An empty list opens and shows "No results". Enter does nothing there.
- A `value` that no option has: the placeholder shows, no value is announced, and development builds report it. Of two options with one `value` the first one counts, and that is reported too.
- Every key skips a disabled option, and so does type-ahead. The label of a group is no option.
- Under reduced motion the list or the card stands in its place at once, and its opacity still moves.
- An error that appears moves the closed control sideways once, as in an Input.
- No room below: the list stands above its trigger and unrolls upwards. The corners that change are those at the gap.
- It opens again while it rolls up: it turns round from where it is.
- At a text size of 200% the corners of the trigger return to half of its new height.
- The first frame of the list already has its place and its full height, because the height is calculated from the rows.

## Scope

Owns: Select in egui, and the list and the closed control that Combobox shares.
Touches shared: the egui line of `platforms` in `design/components/select.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: typing into the control (83), and a smaller size (decision D40). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- egui remembers the size of a popup's first opening. The kit passes the height in and never reads it back (`research/egui-native.md`).

## Open questions

None.
