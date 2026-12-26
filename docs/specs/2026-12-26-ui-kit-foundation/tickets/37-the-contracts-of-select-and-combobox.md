---
id: ui-kit-foundation/37
type: task
title: "The contracts of Select and Combobox"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18, R21]
areas: [contracts/select, contracts/combobox]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 37: The contracts of Select and Combobox

## Outcome

The contracts of Select and Combobox stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, R21, and the sections Select and Combobox of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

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

Produces (exact, because 6 tickets build on it):
- `design/components/select.json` and `design/components/combobox.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/select.json` and `design/gallery/combobox.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Select and Combobox in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the two sections, five each, then each case stands in its contract, with the three cases that every control has. Every case of Combobox presses the closed control first and then types into the part `input`. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given the opening of the list, then height, opacity, distance and the four corners each follow the progress of `unroll` through the values of the section. The way back has the duration `d160` on `out`. Verify: a test that reads the movements at a progress of 0, 0.12, 0.2, 0.4 and 1.
- [ ] AC4 Given an example with "kestrel-3-large-2026-11-preview" in a window 240 wide, then the open list shows it in two lines, with 6 above and below its text, and 14 in Flutter. Verify: review of the example and of the part `row`.
- [ ] AC5 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC6 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- A corner of the trigger returns to half of its height, which is 20 only for a height of 40.
- The focus line of a Select shows for the keyboard only. That of a Combobox stays while its field has the focus.
- With `filter` off, `loading` shows the Spinner, and the list stays open.
- In Flutter the card has the movements of a Dialog and the values of "Cards from the bottom" in section 2. The radius is `container`, the card keeps 8 to the left, right and lower edge, and it is at most 416 wide.
- Both contracts hold the movement at an error from the section Input: 0, −6, 6, −4, 4, −2 and 0 in 450 ms, evenly.
- The examples and fixtures hold no Field, because 78 and 80 do not wait for it. The `label` of the control names it.
- Order of events: `onValueChange`, then `onQueryChange` with the empty text, then `onOpenChange`.
- `differences` of Combobox says that Flutter has no active descendant, and that the label of the active row is announced by itself after an arrow key.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Select and Combobox.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Select stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
