---
id: ui-kit-foundation/35
type: task
title: "The contracts of Popover, Dialog and Alert Dialog"
status: ready-for-agent
blocked_by: [27, 34]
covers: [R16, R18, R21]
areas: [contracts/popover, contracts/dialog, contracts/alert-dialog]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 35: The contracts of Popover, Dialog and Alert Dialog

## Outcome

The contracts of Popover, Dialog and Alert Dialog stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, R21, and the sections Popover, Dialog and Alert Dialog of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `readContracts()` in `tools/contracts/read.ts` (from 04)
- `platforms` stands in a contract on one line per platform with an empty line between them (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `look.ts` in the folder of a component (from 13)
- `look.g.dart` in the folder of a component (from 14)
- `look.rs` in the module of a component (from 15)
- The three platforms pass every case of `button.json`, `switch.json` and `spinner.json` (from 27)
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- The tables, lists and cases of `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md` (existing).

Produces (exact, because 7 tickets build on it):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Popover, Dialog and Alert Dialog in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the three sections, then the three of Popover, the first five of Dialog and the five of Alert Dialog stand in their contracts. A case for the web and egui expects the focus on the first field of a Dialog, and one for Flutter expects it on the card. One more case expects the title of a Dialog as a heading of level 2. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given the fixture of a Dialog, then it is the dialog "Add a command" of S4: a trigger, a Field with an Input, "Cancel" and "Add command". The fixture of an Alert Dialog is the question of S5. Verify: review of the two fixtures.
- [ ] AC4 Each of the three gallery files has examples that start open. There is one for each side of a Popover, one that is higher than its window, and one of an Alert Dialog with `destructive`. Verify: `bun run check design`, and review.
- [ ] AC5 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC6 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- The movements of a Dialog differ by platform: `panel` from 20 below on the web and in egui, `sheet` from below the screen in Flutter.
- In Flutter the card has the values of "Cards from the bottom" in section 2. The radius is `container`, the card keeps 8 to the left, right and lower edge, and it is at most 416 wide. It is at most as high as the screen without its safe areas and 16.
- The 8 between a panel and its trigger is its `offset`. The 8 to the edges of the window stands under `numbers`.
- The positions of a Popover count away from its trigger, so a panel above it moves the other way.
- The numbers of the drag, 110 and 900 per second, stand under `numbers` and hold for Flutter only.
- Order of events: `onAction` comes before `onOpenChange`.
- The fixture of a Popover holds Buttons only, because its builders do not wait for a text field.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Popover, Dialog and Alert Dialog.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. The two cases of Dialog with a Select inside come in 84, because Select does not exist yet. A form that a writer cannot write is reported, not mended here.

## Open questions

None.
