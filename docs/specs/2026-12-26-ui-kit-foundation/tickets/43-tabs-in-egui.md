---
id: ui-kit-foundation/43
type: story
title: "Tabs in egui"
status: ready-for-agent
blocked_by: [40]
covers: [R18, R19, R20]
areas: [egui/tabs]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 43: Tabs in egui

## Outcome

An egui application switches between the parts of a page with Tabs, by pointer and with the arrow keys. The mark glides to the chosen tab, and the new panel comes up from 4 below. Demo path: run `bun run gallery egui tabs`, press ArrowRight on the first tab, and watch the mark and the panel.

## Why

The settings screen is made of three tabs (S1 to S3). Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Tabs. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json` (from 31)
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json` (from 31)
- `next_in_group(entries, active, key, options)` (from 40)
- `pill(ui, id, target, draw)` in the module `shared` (from 40)
- `scroll_row(ui, id, active, draw)` in the module `shared` (from 40)
- `pressable(ui, id, rect, options)` in the module `shared` (from 25)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `Button::new(label)` (from 25)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 53 and 87 build on it):
- `Tabs::new(label, items, &mut value)`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/tabs.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui tabs` without a difference.
- [ ] AC2 Given a new choice, then the old panel is gone in the next frame. The new one enters with its opacity and from 4 below, in `d200` on `out`. Verify: a test with the harness at 0, 100 and 200 ms.
- [ ] AC3 Given the variant `line`, then the list has a line in `border` along its lower edge only, and the mark is 1 high in `primary.outline` on it. The mark glides on `pill`, as in the variant `pill`. Verify: a test with the harness.
- [ ] AC4 Given three tabs, then only the chosen panel is drawn and stands in the tree for screen readers. Verify: a test with the harness.
- [ ] AC5 Given a panel without anything to focus, when Tab leaves the list, then the panel takes the focus and shows the focus line. Given a panel with a Button, then the Button takes it. Verify: a test with the harness with both panels.
- [ ] AC6 Given more tabs than fit, when End is pressed, then the list scrolls and the last tab is in view. Its focus line is not cut off, also in the variant `line`. Verify: a test with the harness with a narrow parent.
- [ ] AC7 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC8 The styles of Tabs use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- No `value` is given: the first tab is chosen, and no event fires.
- The application sets another `value`: the mark glides, the panel changes, and no event fires.
- The chosen tab is disabled: it stays chosen, and Tab lands on the first tab that is not disabled.
- With `stretch` all tabs are equally wide, also with labels of different length.
- The arrow keys must not jump to the nearest control, as egui does by itself.

## Scope

Owns: Tabs in egui.
Touches shared: the egui line of `platforms` in `design/components/tabs.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: tabs that stand (decision D40), and keeping the state of a panel that is not shown, which belongs to the application. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
