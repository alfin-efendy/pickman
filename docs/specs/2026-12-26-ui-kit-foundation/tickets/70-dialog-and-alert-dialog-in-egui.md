---
id: ui-kit-foundation/70
type: story
title: "Dialog and Alert Dialog in egui"
status: ready-for-agent
blocked_by: [35, 59, 62]
covers: [R18, R19, R20]
areas: [egui/dialog, egui/alert-dialog, egui/shared/modal]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 70: Dialog and Alert Dialog in egui

## Outcome

An egui application asks for a task to be finished with Dialog, and for an answer with Alert Dialog. The rest of the window rests behind a dark scrim, and the focus stays inside until one of them closes. Demo path: run `bun run gallery egui dialog`, open "Add a command", go round with Tab, and close it with Escape.

## Why

S4 is a Dialog and S5 an Alert Dialog. In Flutter, Select and Combobox come up as the same card. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Dialog and Alert Dialog. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `Presence` (from 62)
- `panel(ctx, id, options, draw)` in the module `shared` (from 62)
- `panel_stack(ctx)` in the module `shared` (from 62)
- The sweep for leaks in `bun run check rust` opens and closes the panel of every page whose contract has the option `open` 200 times (from 62)
- `Field::new(label)` (from 59)
- `Input::new(&mut value)` (from 56)
- `Button::new(label)` (from 25)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 84, 87 and 93 build on it):
- `Dialog::new(title)`, with the options of its contract.
- `AlertDialog::new(title, description, action, cancel)`, with the options of its contract.
- `modal(ctx, id, options, draw)` in the module `shared` is the base of a modal panel: the scrim, the rest of the window shut off, the focus that goes round inside, and its return.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/dialog.json` and `design/components/alert-dialog.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui dialog` and `bun run pictures egui alert-dialog` without a difference.
- [ ] AC2 Given an opening Dialog, then the card comes from 20 below and from a scale of 0.97 on `panel`, its opacity takes `d160` and the scrim `d200`. It leaves with opacity, scale 0.98 and 20 downwards in `d160`, together with the scrim. Verify: a test with the harness at the start, in the middle and at the end.
- [ ] AC3 Given a Dialog with a content, two actions and the close button, then Tab goes through them in this order and round again. Shift+Tab goes the other way. Verify: a test with the harness.
- [ ] AC4 Given an open Dialog, then nothing behind it takes a press, scrolls or is announced. Verify: a test with the harness with a Button and a list behind it.
- [ ] AC5 Given a content that is higher than the window, then it scrolls, and title and actions stay in place. Given actions that do not fit in one row, then the row wraps and stays at the end. Verify: a test with the harness at a text size of 200%.
- [ ] AC6 Given the control that opened a Dialog, when the Dialog closes, then that control has the focus. When it is gone, the kit leaves the focus alone. Verify: a test with the harness for both.
- [ ] AC7 Given a long title, then it wraps and ends 8 before the close button. Verify: a test with the harness that compares the places.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Dialog and Alert Dialog use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- A Dialog inside a Dialog: Escape and a press on the scrim close only the topmost.
- A Popover that opens from inside a Dialog stands above it.
- The application sets `open` to no while the card enters: the card turns round.
- A press that begins inside the card and ends on the scrim does not close it.
- A `Modal` of egui that is drawn while it leaves would still shut off the window.

## Scope

Owns: Dialog and Alert Dialog in egui, and the base of a modal panel.
Touches shared: the egui line of `platforms` in `design/components/dialog.json` and `design/components/alert-dialog.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: the two cases with a Select inside (84), and how a Toast behaves beside a Dialog (77). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
