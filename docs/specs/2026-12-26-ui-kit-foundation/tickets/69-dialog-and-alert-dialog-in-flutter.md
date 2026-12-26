---
id: ui-kit-foundation/69
type: story
title: "Dialog and Alert Dialog in Flutter"
status: ready-for-agent
blocked_by: [35, 58, 61]
covers: [R18, R19, R20, R21]
areas: [flutter/dialog, flutter/alert-dialog, flutter/shared/modal, flutter/shared/bottom-card]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 69: Dialog and Alert Dialog in Flutter

## Outcome

A Flutter application asks for a task to be finished with Dialog, and for an answer with Alert Dialog. Both rise from the lower edge as a card, and a Dialog follows the finger that drags it down. Demo path: run `bun run gallery flutter dialog`, open "Add a command", and drag the card down.

## Why

S4 is a Dialog and S5 an Alert Dialog. In Flutter, Select and Combobox come up as the same card. Spec: ui-kit-foundation R18, R19, R20, R21, and in components.md the sections 1 and 2 and those on Dialog and Alert Dialog. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `Presence` (from 61)
- `Panel` in the folder `shared` (from 61)
- `panelStack` in the folder `shared` (from 61)
- The sweep for leaks in `bun run check flutter` opens and closes the panel of every page whose contract has the option `open` 200 times (from 61)
- `PmField` (from 58)
- `PmInput` (from 55)
- `PmButton` (from 24)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `PmDialog`, with the options of its contract.
- `PmAlertDialog`, with the options of its contract.
- `Modal` in the folder `shared` is the base of a modal panel: the scrim, the rest of the page shut off, the focus that goes round inside, and its return.
- `BottomCard` in the folder `shared` is a modal card from the lower edge: its spring, its drag, its greatest width and height, and its place above the on-screen keyboard. It can also stand in its place at once, for a list that a key opens.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/dialog.json` and `design/components/alert-dialog.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter dialog` and `bun run pictures flutter alert-dialog` without a difference.
- [ ] AC2 Given an opening Dialog, then the card rises from below the screen on `sheet`, and the scrim fades in with `d200`. It leaves the same way, with the scrim in `d160`. Verify: a widget test at the start, in the middle and at the end.
- [ ] AC3 Given a card that is dragged down, then it closes past 110 or when the drag ends faster than 900 per second. Else it returns on `sheet`. An Alert Dialog does not move. Verify: widget tests with drags of 100 and 120, and with a quick one.
- [ ] AC4 Given a content that scrolls, then a drag on it moves the content first. It moves the card only while the content is at its top. Verify: a widget test.
- [ ] AC5 Given a window of 844 by 390, then the card is 416 wide and stands in the middle. It keeps 8 to the lower edge, stands above the on-screen keyboard, and is at most as high as the screen without its safe areas and 16. Verify: widget tests in three windows.
- [ ] AC6 Given a Dialog that opens, then the card has the focus, shows no focus line, and no keyboard comes up. Back closes the topmost panel, and in an Alert Dialog it cancels. Verify: widget tests.
- [ ] AC7 Given an open Dialog, then nothing behind it takes a press, scrolls or is announced. Verify: a widget test with a Button and a list behind it.
- [ ] AC8 Given a content that is higher than the window, then it scrolls, and title and actions stay in place. Given actions that do not fit in one row, then the row wraps and stays at the end. Verify: a widget test at a text size of 200%.
- [ ] AC9 Given the control that opened a Dialog, when the Dialog closes, then that control has the focus. When it is gone, the kit leaves the focus alone. Verify: a widget test for both.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-phone.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Dialog and Alert Dialog use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- A Dialog inside a Dialog: Escape and a press on the scrim close only the topmost.
- A Popover that opens from inside a Dialog stands above it.
- The application sets `open` to no while the card enters: the card turns round.
- A press that begins inside the card and ends on the scrim does not close it.
- In a drag, a slow finger that stops before it lets go has the speed 0.

## Scope

Owns: Dialog and Alert Dialog in Flutter, the base of a modal panel and the card from the bottom.
Touches shared: the Flutter line of `platforms` in `design/components/dialog.json` and `design/components/alert-dialog.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: the two cases with a Select inside (84), and how a Toast behaves beside a Dialog (77). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- `GestureDetector` reports no speed below 50 per second. `RawGestureDetector` does.

## Open questions

None.
