---
id: ui-kit-foundation/75
type: story
title: "Toast in Flutter"
status: ready-for-agent
blocked_by: [36, 48, 61]
covers: [R18, R19, R20]
areas: [flutter/toast, flutter/behavior/toast-queue]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 75: Toast in Flutter

## Outcome

A Flutter application says with one line of code that something happened. Up to three toasts stand behind each other, the front one counts its time, and a swipe or its action closes it. Demo path: run `bun run gallery flutter toast`, press the button three times, and rest the pointer on the front toast.

## Why

S1, S3 and S5 tell their results this way. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Toast. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json` (from 36)
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json` (from 36)
- `Presence` (from 61)
- `panelStack` in the folder `shared` (from 61)
- `Exchange` in the folder `shared` (from 48)
- `announce(text, role)` in the folder `shared` (from 48)
- `Pressable` in the folder `shared` (from 24)
- `PmSpinner` (from 17)
- `report(place, message)` in the folder `theme` (from 11)
- `PmIcon(PmIcons.eye)` (from 11)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 86 and 92 build on it):
- `PmToaster` and `PmToaster.of(context).toast(…)`. `toast` returns a handle with `update` and `dismiss`.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/toast.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter toast` without a difference.
- [ ] AC2 Given a toast that has been in front for 1000 ms, when a newer one appears, then the newer one stands in front and the time of the older one stops. When the older one comes forward again, it has its whole 4000 ms. Verify: unit tests of the queue with times.
- [ ] AC3 Given a front toast, then its time stands still while the pointer is over it, while it has the focus, and while the stack of panels holds a modal one. Then it goes on from where it was. Verify: unit tests of the queue with times.
- [ ] AC4 Given four toasts, then three are drawn. Each one behind has the size of the front one, shows no content, and lets 6 of itself be seen above it, 5% smaller. When the front one leaves, the next comes forward on `glide` and takes its own size. Verify: a widget test that compares the places.
- [ ] AC5 Given a swipe to the side or downwards, then the toast leaves in that direction past 48, or when the swipe ends faster than 500 per second. Else it returns. A toast with `loading` returns always, and Escape does not close it either. Verify: a widget test with swipes of 40 and 60, and with a quick one.
- [ ] AC6 Given a toast with `loading` that is updated to `success`, then its content changes as in a Badge, and its 4000 ms start. Verify: a widget test.
- [ ] AC7 Given F6, then the action of the front toast has the focus, or the toast itself when it has none, with the focus line. A second F6 returns the focus. Escape closes the toast that has the focus, and the focus returns. Verify: a widget test.
- [ ] AC8 Given a toast with a title, a description and an action, then "Command removed" and its description are announced once, without "Undo". `error` is announced with the role alert. The place is announced as "Notifications", from the words of the theme. Verify: a widget test of the tree for screen readers.
- [ ] AC9 Given any window, then the toasts stand in the middle, 16 above the safe area. Verify: a widget test with a safe area.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-phone.png`, and the stack beside the numbers of `components.md`, because no picture shows it. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Toast use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- A long title wraps. The toast then has the radius `panel` and 12 above and below.
- `toast` is called where no `Toaster` exists: development builds report it, and nothing breaks.
- The front toast is dismissed while the pointer is over it.
- The action is pressed twice: `onPress` fires once.
- An update of a toast that has left does nothing.
- Enter and leave stand still under reduced motion, and the opacity still fades.

## Scope

Owns: Toast in Flutter, its queue, its place and its handle.
Touches shared: the Flutter line of `platforms` in `design/components/toast.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a stack that fans out (decision D48), and a list of past toasts. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
