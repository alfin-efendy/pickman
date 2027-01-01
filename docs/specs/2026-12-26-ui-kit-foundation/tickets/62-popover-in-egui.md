---
id: ui-kit-foundation/62
type: story
title: "Popover in egui"
status: done
blocked_by: [35]
covers: [R18, R19, R20]
areas: [egui/popover, egui/shared/panel, egui/behavior/presence, egui/behavior/placement, egui/sweeps/leaks]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 62: Popover in egui

## Outcome

An egui application opens a small panel beside a Button. The panel grows out of its trigger, finds its place in the window, leaves the way it came, and gives the focus back. Demo path: run `bun run gallery egui popover`, open the example near the lower edge, and see the panel stand above its trigger. Close it with Escape.

## Why

Popover is the first panel. What it needs for its place, its stack and its leaving serves all the others. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Popover. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `Button::new(label)` (from 25)
- `pressable(ui, id, rect, options)` in the module `shared` (from 25)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `soft_shadow(shadow, rect, radius)` in the module `theme` (from 12)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 8 tickets build on it):
- `Popover::new(label)`, with the options of its contract.
- `Presence` in the crate `pickman-behavior` says whether a panel is entering, open, leaving or gone, with its progress. When it opens again while it leaves, it turns round from where it is.
- `place_panel(trigger, panel, window, side, align)` in the crate `pickman-behavior` gives position, side and largest height, as section 2 of `components.md` says.
- `panel(ctx, id, options, draw)` in the module `shared` is the base of a panel: its place in the stack, the press outside, Escape, the focus and its return, the entrance and the exit.
- `panel_stack(ctx)` in the module `shared` knows the open panels from bottom to top, and whether a modal one is among them.
- The sweep for leaks in `bun run check rust` opens and closes the panel of every page whose contract has the option `open` 200 times. A new page is covered without a change to it.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/popover.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui popover` without a difference.
- [ ] AC2 Given a press on the trigger, then the panel enters with its opacity in `d120`, and with a scale from 0.94 and 6 of travel away from the trigger in `d200`, both on `out`. It grows from the corner nearest to the trigger. It leaves with opacity, scale 0.97 and 3 of travel in `d120`. Verify: a test with the harness at the start, in the middle and at the end.
- [ ] AC3 Given a trigger near an edge of the window, then the panel goes to the other side when it has more room, slides along the trigger, and keeps 8 to every edge. When it is still too high, it scrolls inside. A panel above its trigger moves upwards. Verify: unit tests of the place for the four sides, and one picture.
- [ ] AC4 Given an open panel, when the page scrolls or the window changes, then the panel stays at its trigger. Verify: a test with the harness.
- [ ] AC5 Given a panel that is leaving, when it opens again, then its opacity and scale go on from where they are. While it leaves it takes no input and is not announced. Verify: a test with the harness.
- [ ] AC6 Given an open panel, when the user presses another Button, then the panel closes and that Button is pressed. A press on the trigger closes the panel and does not open it again. Verify: a test with the harness.
- [ ] AC7 Given the last control of the panel, when Tab is pressed, then the panel closes and the focus goes to what follows the trigger. Shift+Tab on the first control closes it and goes to the trigger. A panel without a control takes the focus itself. Verify: a test with the harness.
- [ ] AC8 Given 200 times of opening and closing, then the memory of egui holds as many values and as many visible layers as after the first closing, and no frame is asked for. Verify: the sweep, and a trial page that keeps one value for each opening and must fail.
- [ ] AC9 Given a panel whose content gets higher after its first opening, then the next opening shows all of it. Verify: a test that opens it twice (egui issue 5225).
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Popover use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- `mode` or `primary` changes while the panel is open: it changes its colours and stays open.
- The trigger disappears while the panel is open: the panel closes, and the focus is left to the application.
- Reduced motion turns on in the middle of the entrance: the panel jumps to its place, and its opacity goes on.
- Two panels are open, one inside the other: one press outside and one Escape close only the topmost.
- `Popup` of egui vanishes at once, so the leaving panel is drawn on an area that takes no input.

## Scope

Owns: Popover in egui, and what all panels share.
Touches shared: the egui line of `platforms` in `design/components/popover.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a scrim and a focus that stays inside (70), and panels that a pointer opens by resting (73). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- `find_best_align` of egui is public. The corner radius and the scale of a layer are whole points unless the transform comes after the rounding (`research/egui-native.md`).

## Open questions

None.
