---
id: ui-kit-foundation/34
type: task
title: "The contracts of Input, Textarea, Input Group and Field"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18]
areas: [contracts/input, contracts/textarea, contracts/input-group, contracts/field]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 34: The contracts of Input, Textarea, Input Group and Field

## Outcome

The contracts of Input, Textarea, Input Group and Field stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, and the sections Input, Textarea, Input Group and Field of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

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

Produces (exact, because 8 tickets build on it):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Input, Textarea, Input Group and Field in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the four sections, four, three, two and three, then each case stands in its contract. The cases that every control has stand in Input, Textarea and Input Group. In Input Group the Input inside is the disabled one. With `readOnly`, Enter fires nothing. Input Group gets a third case: at the end, the text stands before the icon and the icon before the Buttons. Field gets two more: with `required` the control is announced as required, and a press on the label puts the caret into its Input. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given an Input Group with "$" before the text, "per day" behind it and a Field with a description around it, then a case expects the description "$ per day Sessions stop at this amount." Verify: review of the case.
- [ ] AC4 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC5 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- The label of Input and Textarea is required outside a Field, so its `required` is `outsideField`. An Input Group has no `label`, because the Input inside it has one. The label of a Field is always required.
- Focus and error together have a line of 2 in `destructive.outline`, and the ring in `destructive.tintHover` stays.
- The movement at an error passes through seven values and does not repeat when the text of the error changes.
- Two values have no axis and stand under `numbers`: `radioGroupGap` 12 in Field, and in Input and Textarea `fingerTextSize` 16 and `fingerLineHeight` 24, for the web only. `differences` says why the last two exist.
- `input.json` holds the parts `handle`, `toolbar` and `toolbarItem`, and their `about` says that they exist in Flutter only. The toolbar has the values of the panel and of a row of a Dropdown Menu, with text `label`. The example `selection`, for Flutter only, shows them after a long press on a word.
- `differences` of Input and Textarea says which buttons the toolbar leaves out, and that a read-only field shows it on iOS too (decision D111).
- Field has the fixture `limit`: the Input Group "Daily limit" with `25.00`, "$" and "per day". When it loses the focus without an amount, the error is "Enter an amount of 0 or more." It goes as soon as the amount is right.
- The examples of Input and Textarea stand alone. Those of Input Group and Field hold no Select and no Tooltip, because their builders do not have them yet.
- No example has two Buttons of the size `iconSm` at one end: in Flutter their press areas of 48 would overlap.
- No case names a part of a Checkbox, a Radio Group or a Toggle Group, because 31 and 32 write those contracts at the same time.
- Selected text has the colour `selection`, and a case can expect the selected text.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Input, Textarea, Input Group and Field.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Input and Input Group stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
