---
id: ui-kit-foundation/33
type: task
title: "The contracts of Badge, Card, Item, Separator and Typography"
status: ready-for-agent
blocked_by: [27]
covers: [R16, R18]
areas: [contracts/badge, contracts/card, contracts/item, contracts/separator, contracts/typography]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 33: The contracts of Badge, Card, Item, Separator and Typography

## Outcome

The contracts of Badge, Card, Item, Separator and Typography stand in `design/components/`, each with its examples in `design/gallery/`. A builder on any platform finds there every option, size, colour, movement, key, role and case that he needs.

## Why

Three platforms are built from these files at the same time, so the files come first. Spec: ui-kit-foundation R16, R18, and the sections Badge, Card, Item, Separator and Typography of components.md. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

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
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, valid, and with `Not built yet.` for all three platforms.
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json`, with every variant, size and state, a long text and a disabled form, as far as the component has them.

## Acceptance criteria

- [ ] AC1 Given the sections of Badge, Card, Item, Separator and Typography in `components.md`, then the contracts hold every option with its type, default and event, and every value of every part. They hold every movement with its spring or duration, every number, every key, the roles and the states. No value differs. Verify: `bun run check design` exits 0, and the review reads each file beside its section.
- [ ] AC2 Given the lists of cases of the five sections, two, one, one, two and one, then each case stands in its contract. For Item these are three: in `responsive`, the actions stand below the text in a window of 639 and beside it in one of 640, both for the web and egui. For Flutter they stand below the text in a window of 1200. The case of a Separator that is announced holds for the web and egui. Verify: review of the cases against the lists, and `bun run check design`.
- [ ] AC3 Given the three platforms turned on in a copy of the repository, when `bun run generate` runs, then each look file of these contracts compiles by itself. Verify: the tests of the three writers in `bun run check`, which take every contract in `design/components/`.
- [ ] AC4 The first example of each page shows the common use of the component, as the mockups have it. Each page also has `wording`, `insteadOf` and `differences` where the section names them. Verify: review beside `mockups/components.png`, and the generated pages in `docs/components/`.

## Test seam

The reader of the contracts and the writers of the look files. The files themselves hold no code.

## Edge cases to pin

- Separator and Card have no name of their own, so their `access` has none.
- The loop of a Badge is one movement with the values 1, 0.6 and 1 over 1600 ms on `inOut`, with `loop` and with `reduced` `jump`. In a loop the curve runs once between two values.
- Badge has the fixture `connection`: a Button "Connect" and a Badge with `live`. A press gives "Connecting…" with `loading`, and 1.5 s later "Connected" in `success`.
- One example of Item is called `responsive`.
- The examples and fixtures hold Button, Switch and Spinner only. No Badge, Toggle Group or Select stands in a Card or an Item, because 50, 51 and 52 do not wait for them.
- `differences` of Typography, Item and Card say that their texts cannot be selected in Flutter (decision D90).
- The blur of a Badge exists on the web only.
- In Flutter a Card always has the padding 16, and an Item with `responsive` is always vertical.
- Digits in a Badge have equal width.
- Where a section gives a duration and no curve, what enters or leaves has `out`, and a colour has `standard`.
- What the schema has no property for stands in `about` of its part, in the words of the section.

## Scope

Owns: the contracts and the gallery files of Badge, Card, Item, Separator and Typography.
Touches shared: the generated files of these contracts: their pages in `docs/components/` and in the packages, and their copies in the Flutter gallery. No generated list changes.
Out of scope: code of a component, and a change to `components.md` or to the schema. A form that a writer cannot write is reported, not mended here.

## Hints (may be stale)

- Drafts of Separator stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\try\`. They are valid against the schema, but nobody has reviewed them. That folder is ignored by git.

## Open questions

None.
