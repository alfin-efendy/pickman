---
id: ui-kit-foundation/32
type: task
title: "The contracts of Checkbox, Radio Group and Label"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18]
areas: [contracts/checkbox, contracts/radio-group, contracts/label]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 32: The contracts of Checkbox, Radio Group and Label

## Outcome

The contracts of Checkbox, Radio Group and Label stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, and the sections Checkbox, Radio Group and Label of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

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

Produces (exact, because 44, 45, 46 and 64 build on it):
- `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/checkbox.json`, `design/gallery/radio-group.json` and `design/gallery/label.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Checkbox, Radio Group and Label in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the sections, then the four of Checkbox, the four of Radio Group and the one of Label with a Checkbox stand in their contracts. The three cases that every control has stand in the first two. Checkbox gets a fifth case: with a description and `invalid`, both are announced. Radio Group gets two more: ArrowRight and ArrowLeft move like ArrowDown and ArrowUp, and Enter fires nothing. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC4 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- The part of a Checkbox is called `square`, because `box` is reserved in Rust.
- With an error the line is in `destructive.outline`, also when the box is checked or mixed. The fill and the dot stay.
- `mixed` has its own event, `onMixedChange`. A press on a mixed box that is already checked fires only that one.
- A row of a Checkbox is at least 32 high in Flutter, and one of a Radio Group at least 36.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Checkbox, Radio Group and Label.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. The case of Label with an Input comes in 64, because Input does not exist yet. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Checkbox stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
