---
id: ui-kit-foundation/24
type: story
title: "Button and Switch work in Flutter as their contracts say"
status: done
blocked_by: [20, 22]
covers: [R18, R19, R20, R21]
areas: [flutter/button, flutter/switch, flutter/shared/press, flutter/shared/cut-text, flutter/shared/field-scope]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 24: Button and Switch work in Flutter as their contracts say

## Outcome

A Flutter application uses `PmButton` and `PmSwitch` by finger, by mouse and by keyboard, in every variant and size. Demo path: run `bun run gallery flutter button`, press each Button, then open the page `switch` and turn a Switch on.

## Why

These two carry the states, the press and the focus line that every later control uses. Spec: ui-kit-foundation R18, R19, R20, R21. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `PmIcon(PmIcons.eye)` (from 11)
- `report(place, message)` in the folder `theme` (from 11)
- The runner of Flutter runs every case of every contract with `"flutter": true` in `bun run check flutter` (from 17)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `PmSpinner` (from 17)
- The sweeps of Flutter in `bun run check flutter` go over every page of the gallery: rest, text at 200% and press areas (from 20)
- `tools/pictures/flutter.ts` (from 20)
- `docs/components/<component>.md` (from 22)

Produces (exact, because 20 tickets build on it):
- `PmButton`, with the options of its contract.
- `PmSwitch`, with the options of its contract.
- `Pressable` in the folder `shared` gives its child the states hover, pressed and focus of section 1 of `components.md`. It also gives the press on letting go inside, the press scale and a press area of at least 48 by 48.
- `CutText` in the folder `shared` ends a one-line text with an ellipsis. A screen reader gets the whole text.
- `FieldScope` in the folder `shared` gives a control what a Field around it sets: label, description, error, `required` and `disabled`. Without a Field it is empty. A control that is disabled from there does not dim itself, because the Field dims once.
- A control takes a `focusNode`, and `control` of a Label takes the same one. Without one, the control makes its own.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `button.json` and `switch.json`, when `bun run check flutter` runs, then every case of both contracts passes, the sweeps find no fault on both pages, and both have accepted pictures of every example and an example on their documentation page. Verify: the output of the command, and `bun run pictures flutter button` and `bun run pictures flutter switch`.
- [ ] AC2 Given a Button of the size `sm`, which is 40 high, then a tap 3 below its lower edge presses it. Verify: a widget test.
- [ ] AC3 Given a finger, then a Button shows no hover, neither during nor after the press. Given a finger that leaves the pressed Button before it lets go, then nothing is pressed. Verify: widget tests with both kinds of pointer.
- [ ] AC4 Given a tap, then no focus line shows. Given Tab on a hardware keyboard, then the line in `ring` is 2 wide, stands 2 outside the edge and has the radius of the part plus 4. Verify: a widget test.
- [ ] AC5 Given `loading` that turns on, then the Spinner grows from no width on the spring `swap` and the label moves with it. The Button keeps its focus, and its semantics value is the word `loading`. Verify: a widget test at 50 ms and at the end.
- [ ] AC6 Given a label that is too long for its room, then it ends with an ellipsis, and the semantics hold the whole text. Verify: a widget test in a narrow parent.
- [ ] AC7 Given a field scope with a label, a description, an error, `required` and `disabled`, then the Switch keeps its own label. It is announced with the rest and is disabled, and the error does not change its look. Verify: a widget test that sets the scope itself.
- [ ] AC8 The styles of Button and Switch use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the two contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- In a list that scrolls, Flutter reports the press up to 100 ms late. The Button still shows its pressed look before it acts.
- A Switch that is pressed twice within 50 ms ends where the last press says, and its thumb turns round on its way.
- A Switch is announced with the flag for a switch and not with the one for a check box.
- A Button of an icon size without an `icon` is reported in debug builds.

## Scope

Owns: Button, Switch and the shared parts of a control for Flutter.
Touches shared: `button.json` and `switch.json` (the line of Flutter), and the generated files.
Out of scope: Field itself (58), and any change to an approved value. When a case cannot pass unchanged, the ticket stops and says so, because the user then decides (Rollout, gate after step 1).

## Hints (may be stale)

- Flutter has no public widget that makes a press area larger than its child, so the kit needs a render object of its own.

## Open questions

None.
