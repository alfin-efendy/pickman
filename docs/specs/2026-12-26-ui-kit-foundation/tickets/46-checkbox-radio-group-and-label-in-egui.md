---
id: ui-kit-foundation/46
type: story
title: "Checkbox, Radio Group and Label in egui"
status: ready-for-agent
blocked_by: [32, 40]
covers: [R18, R19, R20]
areas: [egui/checkbox, egui/radio-group, egui/label, egui/shared/choice-row]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 46: Checkbox, Radio Group and Label in egui

## Outcome

An egui application uses Checkbox for choices of their own and Radio Group for one of a few, both with a press on the whole row. A Label names a control that stands elsewhere, and a press on it reaches that control. Demo path: run `bun run gallery egui radio-group`, press ArrowDown on "Quick", and watch the dot glide to "Balanced".

## Why

Thinking in S2, the permissions of S3 and "Where" in S4 are made of these. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Checkbox, Radio Group and Label. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json` (from 32)
- `design/gallery/checkbox.json`, `design/gallery/radio-group.json` and `design/gallery/label.json` (from 32)
- `next_in_group(entries, active, key, options)` (from 40)
- `pressable(ui, id, rect, options)` in the module `shared` (from 25)
- `FieldScope::of(ui)` in the module `shared` (from 25)
- A control takes an `egui::Id` with `.id(…)`, and `control` of a Label takes the same one (from 25)
- `Switch::new(label, &mut checked)` (from 25)
- `report(ctx, place, message)` in the module `theme` (from 12)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 59, 64, 90 and 93 build on it):
- `Checkbox::new(label, &mut checked)`, with the options of its contract.
- `RadioGroup::new(items, &mut value)`, with the options of its contract.
- `Label::new(text)`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui checkbox`, `bun run pictures egui radio-group` and `bun run pictures egui label` without a difference.
- [ ] AC2 Given a box that is checked, then its mark enters with opacity and with a scale from 0.5 in `d160`, and draws itself in `d300` after 40 ms. When it is unchecked, the mark leaves with opacity and a scale back to 0.5 in `d160`. Verify: a test with the harness at 0, 40, 160 and 340 ms.
- [ ] AC3 Given a choice that goes from one ring to another, then the dot glides on `glide`. The first dot of a group appears at its ring with a scale from 0.5 in `d160`. Verify: a test with the harness.
- [ ] AC4 Given a pressed row, then only the square or the ring shrinks to 0.92. The focus line stands around the square or the ring, not around the row. Verify: a test with the harness.
- [ ] AC5 Given a checked box with an error, then its line is in `destructive.outline` and its fill stays `primary.fill`. In a Radio Group every ring has that line. Verify: a test with the harness.
- [ ] AC6 Given a Label for a Switch, when it is pressed, then the Switch gets the focus and changes. Given one for a Radio Group, then the chosen item gets the focus and nothing changes. Verify: a test with the harness.
- [ ] AC7 Given a control with a `label` and a Label that names it, then it is announced with the text of the Label. Given neither of them and no Field, then `report` writes one line. Verify: a test with the harness of the tree for screen readers.
- [ ] AC8 Given a field scope with a label, an error, `required` and `disabled`, then a Radio Group takes the label and a Checkbox keeps its own. Both are announced with the rest, show the line of an error, and are disabled. Verify: a test with the harness that sets the scope itself.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Checkbox, Radio Group and Label use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- A label in two lines: the square stays centred on the first line.
- A press on a mixed box that is already checked fires `onMixedChange` and not `onCheckedChange`.
- Space does not scroll the page.
- Enter counts as a click in egui, but Checkbox and Radio Group must ignore it.
- `Checkbox::new(label, &mut checked)` has the method `.mixed(&mut mixed)`, and the answer has `mixed_changed()` beside `changed()`.

## Scope

Owns: Checkbox, Radio Group and Label in egui, and the row that they share.
Touches shared: the egui line of `platforms` in `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: the case of Label with an Input (64), and Field itself (59). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
