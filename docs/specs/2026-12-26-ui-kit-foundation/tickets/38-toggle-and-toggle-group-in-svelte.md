---
id: ui-kit-foundation/38
type: story
title: "Toggle and Toggle Group in Svelte"
status: ready-for-agent
blocked_by: [31]
covers: [R18, R19, R20]
areas: [web/toggle, web/toggle-group, web/behavior/group, web/shared/pill, web/shared/scroll-row]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 38: Toggle and Toggle Group in Svelte

## Outcome

A Svelte application uses Toggle for a button that stays on, and Toggle Group for a row of options that share one pill. The pill glides to the chosen option, and the text changes its colour exactly at its edge. Demo path: run `bun run gallery web toggle-group`, press "Dark", then ArrowRight, and watch the pill.

## Why

Theme in S1 is a Toggle Group, and Tabs reuses the pill and the keys of the group. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Toggle and Toggle Group. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json` (from 31)
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json` (from 31)
- `pressable(options)` in the folder `shared` (from 23)
- `cutText(text)` in the folder `shared` (from 23)
- `fieldScope()` in the folder `shared` (from 23)
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one (from 23)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `report(place, message)` in the folder `theme` (from 10)
- `springAt(spring, start, ms)`, in Rust `spring_at(spring, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `Toggle` from `@pickman/svelte/toggle`, with the options of its contract.
- `ToggleGroup` from `@pickman/svelte/toggle-group`, with the options of its contract.
- `nextInGroup(entries, active, key, options)` in the behaviour layer of the web gives the entry that a key leads to. `options` holds `direction` (`row`, `column` or `both`) and `loop`. Disabled entries are skipped.
- `Pill` in the folder `shared` stands behind the chosen entry of a row, glides on `pill`, and draws the text inside it in a second colour.
- `ScrollRow` in the folder `shared` scrolls a row sideways when it does not fit and keeps one entry in view.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/toggle.json` and `design/components/toggle-group.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web toggle` and `bun run pictures web toggle-group` without a difference.
- [ ] AC2 Given one choice, when it goes from the first item to the third, then the pill travels on the spring `pill`. At 100 ms the text inside the pill has `primary.on`, and the text outside it has the colour of an item that is not chosen. Verify: a browser test at 0, 100 and 600 ms.
- [ ] AC3 Given nothing is chosen, when an item is chosen, then the pill fades in at that item in `d160` and does not glide. Verify: a browser test.
- [ ] AC4 Given `multiple`, then every chosen item has a pill of its own that fades in and out in `d160`. `value` lists the items in the order of `items`, not in the order of the presses. Verify: a browser test.
- [ ] AC5 Given reduced motion, then the pill stands at the new item in the next frame. Verify: a browser test.
- [ ] AC6 Given a room that is narrower than the items, then the list scrolls sideways, and the item with the focus is in view. Its focus line lies outside the list and is not cut off. Verify: a browser test with a narrow parent, and a picture.
- [ ] AC7 Given a field scope with a label, an error and `disabled`, then a Toggle Group takes the label and a Toggle keeps its own. Both are announced with the error and as invalid, and both are disabled. Neither looks different because of the error. Verify: a browser test that sets the scope itself.
- [ ] AC8 Given the keys of a group in a row and in a column, with `loop` and without, then the unit gives the next entry, skips disabled ones, and answers Home and End. Verify: unit tests of the group.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Toggle and Toggle Group use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- With several choices, Tab lands on the item that had the focus last, else on the first chosen one, else on the first.
- All items are disabled: Tab skips the group.
- The width of the window changes: the pill stays with its item and does not glide.
- With `stretch` all items are equally wide, also with labels of different length.
- A `value` that no item has, two items with one `value`, and `labelHidden` without an `icon` are reported in development builds.
- Before JavaScript runs, the chosen item already has its pill.

## Scope

Owns: Toggle and Toggle Group in Svelte, the group, the pill and the row that scrolls.
Touches shared: the web line of `platforms` in `design/components/toggle.json` and `design/components/toggle-group.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: Tabs (41) and the Tooltip of a cut text (71). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- The text can stand twice, the upper copy clipped with `clip-path` to the pill.

## Open questions

None.
