---
id: ui-kit-foundation/39
type: story
title: "Toggle and Toggle Group in Flutter"
status: ready-for-agent
blocked_by: [31]
covers: [R18, R19, R20]
areas: [flutter/toggle, flutter/toggle-group, flutter/behavior/group, flutter/shared/pill, flutter/shared/scroll-row]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 39: Toggle and Toggle Group in Flutter

## Outcome

A Flutter application uses Toggle for a button that stays on, and Toggle Group for a row of options that share one pill. The pill glides to the chosen option, and the text changes its colour exactly at its edge. Demo path: run `bun run gallery flutter toggle-group`, press "Dark", then ArrowRight, and watch the pill.

## Why

Theme in S1 is a Toggle Group, and Tabs reuses the pill and the keys of the group. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Toggle and Toggle Group. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json` (from 31)
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json` (from 31)
- `Pressable` in the folder `shared` (from 24)
- `CutText` in the folder `shared` (from 24)
- `FieldScope` in the folder `shared` (from 24)
- A control takes a `focusNode`, and `control` of a Label takes the same one (from 24)
- `PmIcon(PmIcons.eye)` (from 11)
- `report(place, message)` in the folder `theme` (from 11)
- `springAt(spring, start, ms)`, in Rust `spring_at(spring, start, ms)` (from 07)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `PmToggle`, with the options of its contract.
- `PmToggleGroup`, with the options of its contract.
- `nextInGroup(entries, active, key, options)` in the behaviour layer of Flutter gives the entry that a key leads to. `options` holds `direction` (`row`, `column` or `both`) and `loop`. Disabled entries are skipped.
- `Pill` in the folder `shared` stands behind the chosen entry of a row, glides on `pill`, and draws the text inside it in a second colour.
- `ScrollRow` in the folder `shared` scrolls a row sideways when it does not fit and keeps one entry in view.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/toggle.json` and `design/components/toggle-group.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter toggle` and `bun run pictures flutter toggle-group` without a difference.
- [ ] AC2 Given one choice, when it goes from the first item to the third, then the pill travels on the spring `pill`. At 100 ms the text inside the pill has `primary.on`, and the text outside it has the colour of an item that is not chosen. Verify: a widget test at 0, 100 and 600 ms.
- [ ] AC3 Given nothing is chosen, when an item is chosen, then the pill fades in at that item in `d160` and does not glide. Verify: a widget test.
- [ ] AC4 Given `multiple`, then every chosen item has a pill of its own that fades in and out in `d160`. `value` lists the items in the order of `items`, not in the order of the presses. Verify: a widget test.
- [ ] AC5 Given reduced motion, then the pill stands at the new item in the next frame. Verify: a widget test.
- [ ] AC6 Given a room that is narrower than the items, then the list scrolls sideways, and the item with the focus is in view. Its focus line lies outside the list and is not cut off. Verify: a widget test with a narrow parent, and a picture.
- [ ] AC7 Given a field scope with a label, an error and `disabled`, then a Toggle Group takes the label and a Toggle keeps its own. Both are announced with the error and as invalid, and both are disabled. Neither looks different because of the error. Verify: a widget test that sets the scope itself.
- [ ] AC8 Given the keys of a group in a row and in a column, with `loop` and without, then the unit gives the next entry, skips disabled ones, and answers Home and End. Verify: unit tests of the group.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Toggle and Toggle Group use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- With several choices, Tab lands on the item that had the focus last, else on the first chosen one, else on the first.
- All items are disabled: Tab skips the group.
- The width of the window changes: the pill stays with its item and does not glide.
- With `stretch` all items are equally wide, also with labels of different length.
- A `value` that no item has, two items with one `value`, and `labelHidden` without an `icon` are reported in development builds.
- An item is 40 high, and its press area is 48 high. An item with only an icon is at least 48 wide.

## Scope

Owns: Toggle and Toggle Group in Flutter, the group, the pill and the row that scrolls.
Touches shared: the Flutter line of `platforms` in `design/components/toggle.json` and `design/components/toggle-group.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: Tabs (42). A cut text has no Tooltip in Flutter, and a screen reader gets all of it. `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- The text can stand twice, the upper copy inside a `ClipPath` that follows the pill.

## Open questions

None.
