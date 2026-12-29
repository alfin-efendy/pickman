---
id: ui-kit-foundation/47
type: story
title: "Badge in Svelte"
status: ready-for-agent
blocked_by: [33]
covers: [R18, R19, R20]
areas: [web/badge, web/shared/exchange, web/shared/announce]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 47: Badge in Svelte

## Outcome

A Svelte application shows a state or a category in a Badge. When the state changes, the old word leaves upwards, the new one comes from below, and the width follows. Demo path: run `bun run gallery web badge`, press the button that connects, and watch "Connecting…" turn into "Connected".

## Why

The Badge of S2 shows the connection, and Toast reuses its way to exchange a content. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Badge. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json` (from 33)
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json` (from 33)
- `cutText(text)` in the folder `shared` (from 23)
- `Spinner` from `@pickman/svelte/spinner` (from 16)
- `looping(values, duration, curve)` in the folder `theme` (from 10)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 6 tickets build on it):
- `Badge` from `@pickman/svelte/badge`, with the options of its contract.
- `Exchange` in the folder `shared` shows one content and lets it give way to the next: the old one leaves upwards, the new one enters from below, and the width follows.
- `announce(text, role)` in the folder `shared` has a screen reader say a text by itself. `role` is `status` or `alert`.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/badge.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web badge` without a difference.
- [ ] AC2 Given a new label, then the old text leaves in `d120`, 8 upwards. The new one enters from 8 below on `swap`, the width follows on `glide`, and the colours take `d300`. Verify: a browser test at 0, 60, 120 and 300 ms.
- [ ] AC3 Given `loading`, then a Spinner of 12 stands in place of the icon, and the opacity of the Badge is 1 at the start, 0.76 after 400 ms and 0.6 after 800 ms. Under reduced motion it stays at 1. Verify: a browser test with a tolerance of 0.01.
- [ ] AC4 Given a label that changes from "111 left" to "888 left", then its width stays the same. Verify: a browser test.
- [ ] AC5 Given `live`, then a new label is announced once. Without it nothing is announced. Verify: a browser test of the tree for screen readers.
- [ ] AC6 Given an exchange, then both texts blur by 3 while they pass, and no blur is left at the end. Verify: a browser test at 60 ms and at the end.
- [ ] AC7 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC8 The styles of Badge use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- The label changes again before the first change has ended: the newest text wins, and nothing piles up.
- The same label is set again: nothing moves.
- The variant changes and the label stays: only the colours move.
- A Spinner has the sizes 14, 16 and 24. In a Badge, the part gives it its 12.

## Scope

Owns: Badge in Svelte, the exchange of a content and the announcement.
Touches shared: the web line of `platforms` in `design/components/badge.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a Badge that can be pressed or closed. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
