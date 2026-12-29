---
id: ui-kit-foundation/21
type: story
title: "Every page of the egui gallery is pictured, rests and grows"
status: done
blocked_by: [09, 18]
covers: [R12, R15, R28]
areas: [egui/sweeps]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 21: Every page of the egui gallery is pictured, rests and grows

## Outcome

Three tests go over every page of the egui gallery and find a new page by themselves. They picture each example in light and dark, wait for the page to rest, and double the zoom factor. Demo path: change a colour of Spinner, run `bun run pictures egui spinner`, and read which pictures differ.

## Why

A component is finished only when these hold for it, and no component ticket should have to write them again. Spec: ui-kit-foundation R12, R15, R28. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- A fixture is one function in `rust/gallery/src/components/<component>/<fixture>.rs` (from 18)
- `Spinner` (from 18)
- `bun run gallery egui [page]` (from 12)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `bun run pictures <web|flutter|egui> [page]` (from 09)
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports `make(pages, folder, scale)` (from 09)
- The accepted pictures stand in `web/gallery/pictures/`, `flutter/gallery/pictures/` and `rust/gallery/pictures/` (from 09)
- `bun run check` compares the pictures of the system it runs on and names the platforms that it left out (from 09)

Produces (exact, because 20 tickets build on it):
- `tools/pictures/egui.ts` pictures each example of a page alone, in a window of 1200 by 800 or its own, after its steps, with the fonts of the kit and all motion at its end.
- The sweeps of egui in `bun run check rust` go over every page of the gallery: rest and a zoom factor of 2. A new page is covered without a change to them.

## Acceptance criteria

- [ ] AC1 Given the pages `tokens`, `motion` and `spinner`, then `rust/gallery/pictures/` holds one accepted picture for each example in light and in dark, and `bun run pictures egui` on Windows reports no difference. Verify: the command, run twice.
- [ ] AC2 Given an example with `do`, then its picture shows the state after the steps. When the last step is `hold`, it shows the part held down. Given one with `moves`, then it shows the start of the movement. Verify: a test with a trial page.
- [ ] AC3 Given a page at rest, then egui asks for no further frame. A frame that is asked for once at a later time, such as the one of a toast, comes first. A page that breaks this fails and is named with the example. Examples with `moves` are left out. Verify: the sweep, and a trial page that always asks for a frame and must fail.
- [ ] AC4 Given a zoom factor of 2, then no text is cut except the one-line texts that section 1 of `components.md` names, and nothing is wider than the window. Verify: the sweep, and a trial page with a cut text that must fail.

## Test seam

The sweeps themselves, driven with trial pages that each break one rule.

## Edge cases to pin

- The caret of a text field blinks and asks for frames, so it is switched off for both sweeps.
- A picture is made by the software renderer of Windows, also on a machine with a graphics card.
- A picture shows only its example, never the list of the pages.

## Scope

Owns: the pictures and the sweeps of egui.
Touches shared: none.
Out of scope: a comparison between platforms (26) and the 200 times of opening and closing (62).

## Hints (may be stale)

- The delay until the next frame that egui asks for tells whether it rests.

## Open questions

None.
