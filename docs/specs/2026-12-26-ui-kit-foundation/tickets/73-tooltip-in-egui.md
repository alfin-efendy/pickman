---
id: ui-kit-foundation/73
type: story
title: "Tooltip in egui"
status: ready-for-agent
blocked_by: [36, 43, 49, 52, 62]
covers: [R12, R18, R19, R20]
areas: [egui/tooltip, egui/behavior/hover]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 73: Tooltip in egui

## Outcome

An egui application names a Button that shows only an icon with a Tooltip. Every one-line text of the kit that is cut shows itself whole in the same way. Demo path: run `bun run gallery egui tooltip`, rest the pointer on the icon, then go through the page with Tab.

## Why

The button "Show key" in S2 needs a name that can be seen, and a cut text must stay readable. Spec: ui-kit-foundation R12, R18, R19, R20, and in components.md the sections 1 and 2 and the one on Tooltip. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json` (from 36)
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json` (from 36)
- `Presence` (from 62)
- `place_panel(trigger, panel, window, side, align)` (from 62)
- `panel_stack(ctx)` in the module `shared` (from 62)
- `Button::new(label)` (from 25)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `Typography::new(text)` (from 52)
- `soft_shadow(shadow, rect, radius)` in the module `theme` (from 12)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 90 and 93 build on it):
- `Tooltip::new(text)`, with the options of its contract.
- `Hover` in the crate `pickman-behavior` turns pointer and focus events with their times into shown or hidden.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/tooltip.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui tooltip` without a difference.
- [ ] AC2 Given a pointer that rests on the trigger, then the Tooltip is there after 120 ms. It is there at once when the keyboard brings the focus, or when another Tooltip was there less than 300 ms ago. Verify: unit tests with times, and a test with the harness.
- [ ] AC3 Given a pointer that goes from the trigger to the Tooltip, then the Tooltip stays. It hides 120 ms after the pointer has left both, and at once when the trigger is pressed or loses the focus. Verify: unit tests with times, and a test with the harness.
- [ ] AC4 Given the Tooltip, then it enters with opacity and a scale from 0.97 in `d160` on `out`, and leaves with opacity in `d120`. Verify: a test with the harness.
- [ ] AC5 Given a Button, a Toggle Group, a Tab and a Badge whose text is cut, then the pointer shows the whole text as a Tooltip, and so does the focus of the keyboard on the first three. A text that fits shows none. Verify: a test with the harness in a narrow and in a wide parent.
- [ ] AC6 Given a Typography with `maxLines` whose text is cut, then the pointer shows the whole text. It takes no focus. Verify: a test with the harness.
- [ ] AC7 Given a Tooltip whose text equals the label of its trigger, then the text is announced once. Another text is announced as the description of the trigger. Verify: a test with the harness of the tree for screen readers.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Tooltip use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- A disabled trigger shows no Tooltip, because it reacts to nothing.
- A Tooltip in a Popover stands above the Popover, and Escape hides the Tooltip first. With a Dialog it is tested in 77.
- The trigger disappears while its Tooltip shows: the Tooltip goes too.
- The width of the window changes, and a text is no longer cut: it shows no Tooltip any more.
- The tooltip of egui itself answers to the pointer only and has other times.

## Scope

Owns: Tooltip in egui, and the unit that watches the pointer.
Touches shared: the egui line of `platforms` in `design/components/tooltip.json`, the generated files, and `cut_text` in the module `shared`, which every component with a one-line text uses. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a card that opens under the pointer, which comes in wave 3. The closed Select gets the Tooltip of its cut text with 80. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
