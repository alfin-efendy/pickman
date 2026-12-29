---
id: ui-kit-foundation/20
type: story
title: "Every page of the Flutter gallery is pictured, rests, grows and has large press areas"
status: done
blocked_by: [09, 17]
covers: [R12, R15, R21, R28]
areas: [flutter/sweeps]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 20: Every page of the Flutter gallery is pictured, rests, grows and has large press areas

## Outcome

Four tests go over every page of the Flutter gallery and find a new page by themselves. They picture each example in light and dark, wait for the page to rest, double the text size, and measure the press areas. Demo path: change a colour of Spinner, run `bun run pictures flutter spinner`, and read which pictures differ.

## Why

A component is finished only when these hold for it, and no component ticket should have to write them again. Spec: ui-kit-foundation R12, R15, R21, R28. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- A fixture is one function in `flutter/gallery/lib/components/<component>/<fixture>.dart` (from 17)
- `PmSpinner` (from 17)
- `bun run gallery flutter [page]` (from 11)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `bun run pictures <web|flutter|egui> [page]` (from 09)
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports `make(pages, folder, scale)` (from 09)
- The accepted pictures stand in `web/gallery/pictures/`, `flutter/gallery/pictures/` and `rust/gallery/pictures/` (from 09)
- `bun run check` compares the pictures of the system it runs on and names the platforms that it left out (from 09)

Produces (exact, because 21 tickets build on it):
- `tools/pictures/flutter.ts` pictures each example of a page alone, in a window of 390 by 812 or its own, after its steps, with the fonts and the shadows of the kit and all motion at its end.
- The sweeps of Flutter in `bun run check flutter` go over every page of the gallery: rest, text at 200% and press areas. A new page is covered without a change to them.

## Acceptance criteria

- [ ] AC1 Given the pages `tokens`, `motion` and `spinner`, then `flutter/gallery/pictures/` holds one accepted picture for each example in light and in dark, and `bun run pictures flutter` reports no difference. Verify: the command, run in `my-ubuntu` through Windows.
- [ ] AC2 Given an example with `do`, then its picture shows the state after the steps. When the last step is `hold`, it shows the part held down. Given one with `moves`, then it shows the start of the movement. Verify: a test with a trial page.
- [ ] AC3 Given a page at rest, then no frame is scheduled and no ticker runs. A page that breaks this fails and is named with the example. Examples with `moves` are left out. Verify: the sweep, and a trial page with a running ticker that must fail.
- [ ] AC4 Given a text scale of 2, then no text is cut except the one-line texts that section 1 of `components.md` names, and no widget overflows. Verify: the sweep, and a trial page that overflows and must fail.
- [ ] AC5 Given every control of a page, then its press area is at least 48 by 48, and two press areas do not overlap. Verify: the sweep, and a trial page with an area of 47 that must fail.

## Test seam

The sweeps themselves, driven with trial pages that each break one rule.

## Edge cases to pin

- Tests draw no shadows and use a font of boxes unless they are told otherwise.
- The caret of a text field blinks, so a picture hides it.
- A picture shows only its example, never the list of the pages.

## Scope

Owns: the pictures and the sweeps of Flutter.
Touches shared: none.
Out of scope: a comparison between platforms (26) and the 200 times of opening and closing (61).

## Hints (may be stale)

- `flutter_test` has guidelines for press areas of 48 (`androidTapTargetGuideline`), but not for areas that overlap.

## Open questions

None.
