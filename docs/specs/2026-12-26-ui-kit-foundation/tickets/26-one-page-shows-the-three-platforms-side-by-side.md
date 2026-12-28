---
id: ui-kit-foundation/26
type: story
title: "One page shows the three platforms side by side"
status: done
blocked_by: [19, 20, 21]
covers: [R26]
areas: [compare]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 26: One page shows the three platforms side by side

## Outcome

One command makes fresh pictures of all three galleries and puts them on one HTML page: each example in a row, web beside Flutter beside egui, in light and in dark. Demo path: run `bun run compare spinner` and open the page it names.

## Why

No machine can say whether three toolkits look alike, so a person has to see them together. Spec: ui-kit-foundation R26. `mockups/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `tools/pictures/web.ts` (from 19)
- `tools/pictures/flutter.ts` (from 20)
- `tools/pictures/egui.ts` (from 21)
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports `make(pages, folder, scale)` (from 09)
- The commands `bun run pictures`, `bun run compare` and `bun run release` start one file each in `tools/commands/` (from 02)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)

Produces (exact, because 6 tickets build on it):
- `bun run compare [page]` writes `build/compare/index.html` with every page of the gallery, or with one, and prints its path. It pictures all three platforms in scale 2 on the machine it runs on.

## Acceptance criteria

- [ ] AC1 Given Windows, when `bun run compare` runs, then the page holds every example of `spinner`, `tokens` and `motion` in light and in dark. The three platforms stand in one row, with the name of the page and of the example. Verify: a test that reads the page, and a look at it.
- [ ] AC2 Given an example that a platform does not have, then its place says why: "Not built yet.", or the platforms that `only` names. Verify: a test with a page that the web alone has, and one with an example for two platforms.
- [ ] AC3 Given a run, then `git status` is the same before and after it. No accepted picture changes. Verify: a test that compares both.

## Test seam

The function that puts the page together, fed with pictures of a trial platform.

## Edge cases to pin

- A platform whose tool is missing is named on the page and in the output, and the exit code is 1.
- Examples are paired by their names, not by their order.

## Scope

Owns: the command and its page.
Touches shared: none.
Out of scope: accepting pictures (09) and judging them.

## Hints (may be stale)

- The mockups in `docs/specs/2026-12-26-ui-kit-foundation/mockups/` can stand beside the examples, to help the eye.

## Open questions

None.
