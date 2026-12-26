---
id: ui-kit-foundation/50
type: story
title: "Card, Item, Separator and Typography in Svelte"
status: ready-for-agent
blocked_by: [33]
covers: [R18, R19, R20]
areas: [web/card, web/item, web/separator, web/typography]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 50: Card, Item, Separator and Typography in Svelte

## Outcome

A Svelte application arranges a page with Card and Item, parts it with Separator, and writes its texts with Typography. A row turns from side by side to one below the other when the window is narrow. Demo path: run `bun run gallery web item`, open the example `responsive`, and change the width of the window.

## Why

Every card and every row of the settings screen is made of these. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Card, Item, Separator and Typography. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json` (from 33)
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json` (from 33)
- `cutText(text)` in the folder `shared` (from 23)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `Card` from `@pickman/svelte/card`, with the options of its contract.
- `Item` from `@pickman/svelte/item`, with the options of its contract.
- `Separator` from `@pickman/svelte/separator`, with the options of its contract.
- `Typography` from `@pickman/svelte/typography`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web card`, `bun run pictures web item`, `bun run pictures web separator` and `bun run pictures web typography` without a difference.
- [ ] AC2 Given a window of 640, then a Card has the padding 24. Given one of 639, then it has 16. Verify: a browser test in both windows.
- [ ] AC3 Given a Card with a title, a description and an action, then the action stands at the end of the header, centred beside both texts, 12 away from them. Between header, contents and footer are 16. Verify: a browser test that compares the places.
- [ ] AC4 Given an Item in a column with media and actions, then the media stay beside the text, and the actions stand below both, over the whole width. Verify: a browser test that compares the places.
- [ ] AC5 Given Typography in each of its ten variants and six tones, then size, line, weight, family and colour are those of the tokens. With `level` it is a heading of that level, without it a plain text. Verify: a browser test that goes over all of them.
- [ ] AC6 Given `maxLines` of 2 and a longer text, then the second line ends with an ellipsis, and a screen reader gets the whole text. Verify: a browser test.
- [ ] AC7 Given a description in an Item, then the user can select and copy it. Verify: a browser test.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Card, Item, Separator and Typography use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A Card without title, description and action has no header and no gap for it.
- A long title beside an action wraps, and the action keeps its size.
- A Separator that stands is as high as the row around it.
- Card, Item and Separator fill the width of their parent. Typography is as wide as its text.

## Scope

Owns: Card, Item, Separator and Typography in Svelte.
Touches shared: the web line of `platforms` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a Card or an Item that can be pressed (decision D48), and the Tooltip of a text with `maxLines` (71). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- The breakpoint is the width of the window, not that of the parent, so it is a media query and no container query.

## Open questions

None.
