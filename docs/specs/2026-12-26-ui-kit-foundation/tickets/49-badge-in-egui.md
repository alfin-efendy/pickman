---
id: ui-kit-foundation/49
type: story
title: "Badge in egui"
status: ready-for-agent
blocked_by: [33]
covers: [R18, R19, R20]
areas: [egui/badge, egui/shared/exchange, egui/shared/announce]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 49: Badge in egui

## Outcome

An egui application shows a state or a category in a Badge. When the state changes, the old word leaves upwards, the new one comes from below, and the width follows. Demo path: run `bun run gallery egui badge`, press the button that connects, and watch "Connecting…" turn into "Connected".

## Why

The Badge of S2 shows the connection, and Toast reuses its way to exchange a content. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Badge. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json` (from 33)
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json` (from 33)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `Spinner` (from 18)
- `looping(ctx, id, values, duration, curve)` in the module `theme` (from 12)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 6 tickets build on it):
- `Badge::new(label)`, with the options of its contract.
- `exchange(ui, id, key, draw)` in the module `shared` shows one content and lets it give way to the next: the old one leaves upwards, the new one enters from below, and the width follows.
- `announce(ctx, text, role)` in the module `shared` has a screen reader say a text by itself. `role` is `Status` or `Alert`.
- `digits(ui, text, style)` in the module `shared` writes a text and gives each digit a cell of fixed width.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/badge.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui badge` without a difference.
- [ ] AC2 Given a new label, then the old text leaves in `d120`, 8 upwards. The new one enters from 8 below on `swap`, the width follows on `glide`, and the colours take `d300`. Verify: a test with the harness at 0, 60, 120 and 300 ms.
- [ ] AC3 Given `loading`, then a Spinner of 12 stands in place of the icon, and the opacity of the Badge is 1 at the start, 0.76 after 400 ms and 0.6 after 800 ms. Under reduced motion it stays at 1. Verify: a test with the harness with a tolerance of 0.01.
- [ ] AC4 Given a label that changes from "111 left" to "888 left", then its width stays the same. Verify: a test with the harness.
- [ ] AC5 Given `live`, then a new label is announced once. Without it nothing is announced. Verify: a test with the harness of the tree for screen readers.
- [ ] AC6 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC7 The styles of Badge use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- The label changes again before the first change has ended: the newest text wins, and nothing piles up.
- The same label is set again: nothing moves.
- The variant changes and the label stays: only the colours move.
- A Spinner has the sizes 14, 16 and 24. In a Badge, the part gives it its 12.

## Scope

Owns: Badge in egui, the exchange of a content, the announcement and the digits of equal width.
Touches shared: the egui line of `platforms` in `design/components/badge.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a Badge that can be pressed or closed. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
