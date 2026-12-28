---
id: ui-kit-foundation/19
type: story
title: "Every page of the web gallery is pictured, rests, grows and works without JavaScript"
status: done
blocked_by: [09, 16]
covers: [R11, R12, R15, R23, R28]
areas: [web/sweeps]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 19: Every page of the web gallery is pictured, rests, grows and works without JavaScript

## Outcome

Four tests go over every page of the web gallery and find a new page by themselves. They picture each example in light and dark, wait for the page to rest, double the text size, and open the page with JavaScript off. Demo path: change a colour of Spinner, run `bun run pictures web spinner`, and read which pictures differ.

## Why

A component is finished only when these hold for it, and no component ticket should have to write them again. Spec: ui-kit-foundation R11, R12, R15, R23, R28. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- A fixture is one file, `web/gallery/src/components/<component>/<fixture>.svelte` (from 16)
- `Spinner` from `@pickman/svelte/spinner` (from 16)
- `bun run gallery web [page]` (from 10)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `bun run pictures <web|flutter|egui> [page]` (from 09)
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports `make(pages, folder, scale)` (from 09)
- The accepted pictures stand in `web/gallery/pictures/`, `flutter/gallery/pictures/` and `rust/gallery/pictures/` (from 09)
- `bun run check` compares the pictures of the system it runs on and names the platforms that it left out (from 09)

Produces (exact, because 20 tickets build on it):
- `tools/pictures/web.ts` pictures each example of a page alone, in a window of 1200 by 800 or its own, after its steps, with the fonts of the kit and all motion at its end.
- The sweeps of the web in `bun run check web` go over every page of the gallery: rest, text at 200% and the page without JavaScript. A new page is covered without a change to them.

## Acceptance criteria

- [ ] AC1 Given the pages `tokens`, `motion` and `spinner`, then `web/gallery/pictures/` holds one accepted picture for each example in light and in dark, and `bun run pictures web` reports no difference. Verify: the command, run in `my-ubuntu` through Windows.
- [ ] AC2 Given an example with `do`, then its picture shows the state after the steps. When the last step is `hold`, it shows the part held down. Given one with `moves`, then it shows the start of the movement. Verify: a test with a trial page.
- [ ] AC3 Given a page at rest, then for one second it runs no animation, no timer and no frame callback. A timer that waits once, such as the one of a toast, runs out first. A page that breaks this fails and is named with the example. Examples with `moves` are left out. Verify: the sweep, and a trial page with a timer that must fail.
- [ ] AC4 Given a text size of 200%, then no text is cut except the one-line texts that section 1 of `components.md` names, and nothing is wider than the window. Verify: the sweep, and a trial page with a cut text that must fail.
- [ ] AC5 Given a page that a server rendered and JavaScript is off, then every example shows its texts, in light and in dark. Verify: the sweep, and a trial example that needs JavaScript and must fail.

## Test seam

The sweeps themselves, driven with trial pages that each break one rule.

## Edge cases to pin

- The caret of a text field blinks, so a picture hides it.
- An example that sets a window of its own, such as 639 wide, is pictured in it.
- A picture shows only its example, never the list of the pages. A new page would otherwise change all of them.

## Scope

Owns: the pictures and the sweeps of the web.
Touches shared: none.
Out of scope: a comparison between platforms (26) and the 200 times of opening and closing (60).

## Hints (may be stale)

- `document.getAnimations()` lists running animations and transitions.

## Open questions

None.
