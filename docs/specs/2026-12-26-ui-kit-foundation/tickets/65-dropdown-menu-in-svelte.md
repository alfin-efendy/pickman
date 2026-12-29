---
id: ui-kit-foundation/65
type: story
title: "Dropdown Menu in Svelte"
status: ready-for-agent
blocked_by: [36, 38, 50, 60]
covers: [R18, R19, R20]
areas: [web/dropdown-menu, web/behavior/type-ahead, web/shared/rows]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 65: Dropdown Menu in Svelte

## Outcome

A Svelte application offers actions behind a Button in a menu, with check rows, radio rows and submenus. Its highlight glides after the pointer, and letters lead to a row. Demo path: run `bun run gallery web dropdown-menu`, press ArrowDown on the trigger, then "r", then Enter.

## Why

Every command in S3 has such a menu, and the lists of Select and Combobox use the same rows. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Dropdown Menu. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json` (from 36)
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json` (from 36)
- `Panel` in the folder `shared` (from 60)
- `panelStack` in the folder `shared` (from 60)
- `placed(trigger, side, align)` in the folder `shared` (from 60)
- `nextInGroup(entries, active, key, options)` (from 38)
- `Separator` from `@pickman/svelte/separator` (from 50)
- `fold(text)` (from 06)
- `cutText(text)` in the folder `shared` (from 23)
- `Icon` from `@pickman/svelte/theme` (from 10)
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times (from 60)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 78, 81 and 91 build on it):
- `DropdownMenu` from `@pickman/svelte/dropdown-menu`, with the options of its contract.
- `typeAhead(labels, active, letters)` in the behaviour layer of the web gives the row that the letters lead to. `letters` carry their times.
- `Rows` in the folder `shared` draws the rows of a list with one highlight. The highlight glides after the pointer and jumps after a key, and the active row stays in view.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/dropdown-menu.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web dropdown-menu` without a difference.
- [ ] AC2 Given a menu that a press opened, then no row is active until the pointer or a key reaches one. The highlight then glides on `glide` after the pointer and jumps after a key. When the pointer leaves the rows, the last one stays active. Verify: a browser test.
- [ ] AC3 Given a menu that a key opened, then it stands complete in the first frame. ArrowUp on the trigger opens it with the last row active. Given a press, then the menu enters as a Popover does. Verify: a browser test at the first frame.
- [ ] AC4 Given letters within 500 ms of each other, then they form a word, and the next row that starts with it becomes active. One letter pressed several times steps through its rows. "é" finds "Edit". Verify: unit tests with times.
- [ ] AC5 Given a pointer that rests on the row of a submenu for 100 ms, then the submenu stands beside that row, 8 from the panel. It stays open for 300 ms while the pointer moves towards it over other rows. Verify: a browser test with a path of the pointer.
- [ ] AC6 Given an open submenu, when Escape or ArrowLeft is pressed, then only the submenu closes, and its row has the focus. A press outside closes the menu with all submenus. Verify: a browser test.
- [ ] AC7 Given a press on an action, then `onPress` of that row comes before `onOpenChange`. A check row and a radio row change and leave the menu open. Verify: a browser test that reads the order of the events.
- [ ] AC8 Given more rows than the window has room for, then the menu scrolls inside, and the active row is in view after each key. Verify: a browser test in a low window.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Dropdown Menu use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- Every row is disabled: the menu opens, no row becomes active, and Escape closes it.
- A label that is too long ends with an ellipsis. The shortcut keeps its place at the end.
- The entries change while the menu is open: the active row stays the same entry, else none is active.
- A destructive row has its own highlight, in `destructive.tint`.
- Tab closes the menu and moves on from the trigger.
- Right after the menu has opened, letting go of the same press must not press a row.

## Scope

Owns: Dropdown Menu in Svelte, the rows of a list and type-ahead.
Touches shared: the web line of `platforms` in `design/components/dropdown-menu.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a menu that a right click opens, and a menu bar. Both come in wave 3. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
