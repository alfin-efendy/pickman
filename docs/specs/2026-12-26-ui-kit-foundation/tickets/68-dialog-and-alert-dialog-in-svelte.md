---
id: ui-kit-foundation/68
type: story
title: "Dialog and Alert Dialog in Svelte"
status: ready-for-agent
blocked_by: [35, 57, 60]
covers: [R18, R19, R20]
areas: [web/dialog, web/alert-dialog, web/shared/modal]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 68: Dialog and Alert Dialog in Svelte

## Outcome

A Svelte application asks for a task to be finished with Dialog, and for an answer with Alert Dialog. The rest of the page rests behind a dark scrim, and the focus stays inside until one of them closes. Demo path: run `bun run gallery web dialog`, open "Add a command", go round with Tab, and close it with Escape.

## Why

S4 is a Dialog and S5 an Alert Dialog. In Flutter, Select and Combobox come up as the same card. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Dialog and Alert Dialog. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `Presence` (from 60)
- `Panel` in the folder `shared` (from 60)
- `panelStack` in the folder `shared` (from 60)
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times (from 60)
- `Field` from `@pickman/svelte/field` (from 57)
- `Input` from `@pickman/svelte/input` (from 54)
- `Button` from `@pickman/svelte/button` (from 23)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 84, 85 and 91 build on it):
- `Dialog` from `@pickman/svelte/dialog`, with the options of its contract.
- `AlertDialog` from `@pickman/svelte/alert-dialog`, with the options of its contract.
- `Modal` in the folder `shared` is the base of a modal panel: the scrim, the rest of the page shut off, the focus that goes round inside, and its return.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/dialog.json` and `design/components/alert-dialog.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web dialog` and `bun run pictures web alert-dialog` without a difference.
- [ ] AC2 Given an opening Dialog, then the card comes from 20 below and from a scale of 0.97 on `panel`, its opacity takes `d160` and the scrim `d200`. It leaves with opacity, scale 0.98 and 20 downwards in `d160`, together with the scrim. Verify: a browser test at the start, in the middle and at the end.
- [ ] AC3 Given a Dialog with a content, two actions and the close button, then Tab goes through them in this order and round again. Shift+Tab goes the other way. Verify: a browser test.
- [ ] AC4 Given an open Dialog, then nothing behind it takes a press, scrolls or is announced. Verify: a browser test with a Button and a list behind it.
- [ ] AC5 Given a content that is higher than the window, then it scrolls, and title and actions stay in place. Given actions that do not fit in one row, then the row wraps and stays at the end. Verify: a browser test at a text size of 200%.
- [ ] AC6 Given the control that opened a Dialog, when the Dialog closes, then that control has the focus. When it is gone, the kit leaves the focus alone. Verify: a browser test for both.
- [ ] AC7 Given a long title, then it wraps and ends 8 before the close button. Verify: a browser test that compares the places.
- [ ] AC8 Given a Dialog that is leaving, then a press on its scrim does not reach the page. Given two open Dialogs, then the page scrolls again only after both have closed, and the body never gets `position: fixed`. Verify: browser tests.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Dialog and Alert Dialog use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A Dialog inside a Dialog: Escape and a press on the scrim close only the topmost.
- A Popover that opens from inside a Dialog stands above it.
- The application sets `open` to no while the card enters: the card turns round.
- A press that begins inside the card and ends on the scrim does not close it.
- `closedby` is younger than the oldest browser of the kit, so a press on the scrim needs a second way.
- A `<dialog>` that a server rendered as open is not modal until JavaScript runs.

## Scope

Owns: Dialog and Alert Dialog in Svelte, and the base of a modal panel.
Touches shared: the web line of `platforms` in `design/components/dialog.json` and `design/components/alert-dialog.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: the two cases with a Select inside (84), and how a Toast behaves beside a Dialog (77). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- `<dialog>` with `showModal()` brings the top layer, Escape, the page behind it and the return of the focus. Taking it out of the page without `close()` does not return the focus.

## Open questions

None.
