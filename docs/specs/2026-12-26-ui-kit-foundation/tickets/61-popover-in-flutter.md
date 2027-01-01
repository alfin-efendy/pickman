---
id: ui-kit-foundation/61
type: story
title: "Popover in Flutter"
status: done
blocked_by: [35]
covers: [R18, R19, R20]
areas: [flutter/popover, flutter/shared/panel, flutter/behavior/presence, flutter/behavior/placement, flutter/sweeps/leaks]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 61: Popover in Flutter

## Outcome

A Flutter application opens a small panel beside a Button. The panel grows out of its trigger, finds its place in the window, leaves the way it came, and gives the focus back. Demo path: run `bun run gallery flutter popover`, open the example near the lower edge, and see the panel stand above its trigger. Close it with Escape.

## Why

Popover is the first panel. What it needs for its place, its stack and its leaving serves all the others. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Popover. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `PmButton` (from 24)
- `Pressable` in the folder `shared` (from 24)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 9 tickets build on it):
- `PmPopover`, with the options of its contract.
- `Presence` in the behaviour layer of Flutter says whether a panel is entering, open, leaving or gone, with its progress. When it opens again while it leaves, it turns round from where it is.
- `placePanel(trigger, panel, window, side, align)` in the behaviour layer of Flutter gives position, side and largest height, as section 2 of `components.md` says.
- `Panel` in the folder `shared` is the base of a panel: its place in the stack, the press outside, Escape, the focus and its return, the entrance and the exit.
- `panelStack` in the folder `shared` knows the open panels from bottom to top, and whether a modal one is among them.
- The sweep for leaks in `bun run check flutter` opens and closes the panel of every page whose contract has the option `open` 200 times. A new page is covered without a change to it.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/popover.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter popover` without a difference.
- [ ] AC2 Given a press on the trigger, then the panel enters with its opacity in `d120`, and with a scale from 0.94 and 6 of travel away from the trigger in `d200`, both on `out`. It grows from the corner nearest to the trigger. It leaves with opacity, scale 0.97 and 3 of travel in `d120`. Verify: a widget test at the start, in the middle and at the end.
- [ ] AC3 Given a trigger near an edge of the window, then the panel goes to the other side when it has more room, slides along the trigger, and keeps 8 to every edge. When it is still too high, it scrolls inside. A panel above its trigger moves upwards. Verify: unit tests of the place for the four sides, and one picture.
- [ ] AC4 Given an open panel, when the page scrolls or the window changes, then the panel stays at its trigger. Verify: a widget test.
- [ ] AC5 Given a panel that is leaving, when it opens again, then its opacity and scale go on from where they are. While it leaves it takes no input and is not announced. Verify: a widget test.
- [ ] AC6 Given an open panel, when the user presses another Button, then the panel closes and that Button is not pressed. A press on the trigger closes the panel and does not open it again. Back on Android closes it. Verify: widget tests.
- [ ] AC7 Given the last control of the panel, when Tab is pressed, then the panel closes and the focus goes to what follows the trigger. Shift+Tab on the first control closes it and goes to the trigger. A panel without a control takes the focus itself. Verify: a widget test.
- [ ] AC8 Given 200 times of opening and closing, then the numbers of listeners, timers, frames and elements are the same as before. Verify: the sweep, and a trial page that leaves a listener behind and must fail.
- [ ] AC9 Given an on-screen keyboard, then its upper edge counts as the lower edge of the window. Verify: a widget test with an inset.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Popover use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- `mode` or `primary` changes while the panel is open: it changes its colours and stays open.
- The trigger disappears while the panel is open: the panel closes, and the focus is left to the application.
- Reduced motion turns on in the middle of the entrance: the panel jumps to its place, and its opacity goes on.
- Two panels are open, one inside the other: one press outside and one Escape close only the topmost.
- The panel keeps the theme of its place, although it stands in the overlay of the application.

## Scope

Owns: Popover in Flutter, and what all panels share.
Touches shared: the Flutter line of `platforms` in `design/components/popover.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a scrim and a focus that stays inside (69), and panels that a pointer opens by resting (72). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- `OverlayPortal.overlayChildLayoutBuilder` gives the place of the trigger and the size of the overlay (`research/flutter-native.md`).

## Open questions

None.
