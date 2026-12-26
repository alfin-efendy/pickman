---
id: ui-kit-foundation/31
type: task
title: "The contracts of Toggle, Toggle Group and Tabs"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18]
areas: [contracts/toggle, contracts/toggle-group, contracts/tabs]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 31: The contracts of Toggle, Toggle Group and Tabs

## Outcome

The contracts of Toggle, Toggle Group and Tabs stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, and the sections Toggle, Toggle Group and Tabs of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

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
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Toggle, Toggle Group and Tabs in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the three sections, two, four and three, then each case stands in its contract. The three cases that every control has stand there too. In Tabs a disabled tab takes the place of a disabled control. Toggle Group gets a fifth case: Tab into a group without a choice fires nothing, and Space then chooses the first item. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC4 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- On, a Toggle turns to `primary.hover` and `primary.pressed` under the pointer. The pill of a Toggle Group and of Tabs keeps its fill.
- `pressed` is an option of a Toggle and also a state. On, held down, and both at once are three looks: `primary.fill`, the pressed fill of the variant, and `primary.pressed`.
- The first pill of a Toggle Group fades in with `d160`, like the pills with `multiple`.
- The examples of Toggle and Toggle Group stand alone. The panels of Tabs hold texts, Buttons and Switches only, because 41, 42 and 43 have nothing else at their base.
- `differences` of Toggle Group and Tabs say that in egui the text changes its colour at a straight line, not at the round end of the pill.
- The role of a Toggle Group is a map along `multiple`: `radiogroup` with one choice, `group` with several.
- The default of `value` in Tabs is the first item, so the contract has no `default` and says it in `about`.
- An item of a Toggle Group with only an icon is at least 48 wide in Flutter.
- The variant `line` of Tabs has its line on the lower edge only, so its list and its mark are parts of their own.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Toggle, Toggle Group and Tabs.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Toggle Group stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
