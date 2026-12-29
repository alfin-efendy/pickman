---
id: ui-kit-foundation/72
type: story
title: "Tooltip in Flutter"
status: ready-for-agent
blocked_by: [36, 61]
covers: [R18, R19, R20]
areas: [flutter/tooltip, flutter/behavior/hover]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 72: Tooltip in Flutter

## Outcome

A Flutter application names a Button that shows only an icon with a Tooltip, which a long press brings up. Demo path: run `bun run gallery flutter tooltip` and press the icon for half a second.

## Why

The button "Show key" in S2 needs a name that can be seen. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Tooltip. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json` (from 36)
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json` (from 36)
- `Presence` (from 61)
- `placePanel(trigger, panel, window, side, align)` (from 61)
- `panelStack` in the folder `shared` (from 61)
- `PmButton` (from 24)
- `CutText` in the folder `shared` (from 24)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77 and 89 build on it):
- `PmTooltip`, with the options of its contract.
- `Hover` in the behaviour layer of Flutter turns pointer and focus events with their times into shown or hidden.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/tooltip.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter tooltip` without a difference.
- [ ] AC2 Given a finger that rests on the trigger for 500 ms, then the Tooltip shows, and the trigger is not pressed. It hides 1.5 s after the finger is lifted. A mouse that rests there shows nothing. Verify: unit tests with times, and a widget test.
- [ ] AC3 Given the Tooltip, then it enters with opacity and a scale from 0.97 in `d160` on `out`, and leaves with opacity in `d120`. Verify: a widget test.
- [ ] AC4 Given a Tooltip whose text equals the label of its trigger, then the text is announced once. Another text is announced as the description of the trigger. Verify: a widget test of the tree for screen readers.
- [ ] AC5 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC6 The styles of Tooltip use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- A disabled trigger shows no Tooltip, because it reacts to nothing.
- A Tooltip in a Popover stands above the Popover, and Escape hides the Tooltip first. With a Dialog it is tested in 77.
- The trigger disappears while its Tooltip shows: the Tooltip goes too.
- The property `tooltip` of the trigger holds the text, because the role for it throws in debug builds.

## Scope

Owns: Tooltip in Flutter, and the unit that watches the pointer.
Touches shared: the Flutter line of `platforms` in `design/components/tooltip.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a card that opens under the pointer, which comes in wave 3, and a Tooltip for a cut text, which Flutter does not have. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
