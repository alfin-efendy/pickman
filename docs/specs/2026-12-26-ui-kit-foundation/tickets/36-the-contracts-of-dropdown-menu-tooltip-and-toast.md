---
id: ui-kit-foundation/36
type: task
title: "The contracts of Dropdown Menu, Tooltip and Toast"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18]
areas: [contracts/dropdown-menu, contracts/tooltip, contracts/toast]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 36: The contracts of Dropdown Menu, Tooltip and Toast

## Outcome

The contracts of Dropdown Menu, Tooltip and Toast stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, and the sections Dropdown Menu, Tooltip and Toast of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `readContracts()` in `tools/contracts/read.ts` (from 04)
- `platforms` stands in a contract on one line per platform with an empty line between them (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `look.ts` in the folder of a component (from 13)
- `look.g.dart` in the folder of a component (from 14)
- `look.rs` in the module of a component (from 15)
- The three platforms pass every case of `button.json`, `switch.json` and `spinner.json` (from 27)
- The tables, lists and cases of `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md` (existing).

Produces (exact, because 9 tickets build on it):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Dropdown Menu, Tooltip and Toast in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the three sections, six, four and five, then each case stands in its contract. The first three of Tooltip hold for the web and egui, and the long press holds for Flutter. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given a menu with one entry of each of the six kinds, then the value of a row, its role and its icon follow the axis `entry`. The event of a radio row carries that row, as in `row/compact.onValueChange`. Verify: a test that lists the branches of the part `row`, and review.
- [ ] AC4 Every wait and every distance of the three sections stands under `numbers`: 100, 300 and 500 ms, 120, 300, 500 and 1500 ms, 4000 ms, 48, 500 per second, 6 and 5%. Verify: review of the numbers against the sections.
- [ ] AC5 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC6 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- A row takes its label in lower case with hyphens as its name in a case: `row/copy-path`.
- A menu with a submenu has a row that leads back in Flutter only.
- A Toast has no `open`, and neither has a Tooltip.
- A Toast with `loading` has no `duration`.
- The place of the toasts, `Toaster`, is part of the contract of Toast and not a component of its own.
- Every case and every example of Toast uses the fixture `toaster`: a `Toaster`, and a Button "Notify" that calls `toast(…)` with the options of the case. The step `set` is an update of that toast.
- Two examples of a Tooltip are called `open`, because it has no such option: one with the step `hover` for the web and egui, and one with `hold` for Flutter.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Dropdown Menu, Tooltip and Toast.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Dropdown Menu and Tooltip stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
