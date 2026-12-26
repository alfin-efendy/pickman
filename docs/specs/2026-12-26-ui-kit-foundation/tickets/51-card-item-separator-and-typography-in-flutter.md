---
id: ui-kit-foundation/51
type: story
title: "Card, Item, Separator and Typography in Flutter"
status: ready-for-agent
blocked_by: [33]
covers: [R18, R19, R20]
areas: [flutter/card, flutter/item, flutter/separator, flutter/typography]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 51: Card, Item, Separator and Typography in Flutter

## Outcome

A Flutter application arranges a page with Card and Item, parts it with Separator, and writes its texts with Typography. A row with `responsive` always stands in a column here. Demo path: run `bun run gallery flutter item`, open the example `responsive`, and see the control below its text over the whole width.

## Why

Every card and every row of the settings screen is made of these. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Card, Item, Separator and Typography. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json` (from 33)
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json` (from 33)
- `CutText` in the folder `shared` (from 24)
- `look.g.dart` in the folder of a component (from 14)
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract (from 14)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `MovingValue(vsync, start, kind)` in the folder `theme` (from 11)
- `Part('control', child: …)` (from 17)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- `tools/pictures/flutter.ts` (from 20)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 66, 86, 89 and 92 build on it):
- `PmCard`, with the options of its contract.
- `PmItem`, with the options of its contract.
- `PmSeparator`, with the options of its contract.
- `PmTypography`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, when `bun run check flutter` runs, then it exits 0. Every case that names Flutter passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Dart. Verify: the output of the command, and `bun run pictures flutter card`, `bun run pictures flutter item`, `bun run pictures flutter separator` and `bun run pictures flutter typography` without a difference.
- [ ] AC2 Given any window, then a Card has the padding 16, and an Item with `responsive` stands in a column. Verify: a widget test in a window of 390 and one of 1200.
- [ ] AC3 Given a Card with a title, a description and an action, then the action stands at the end of the header, centred beside both texts, 12 away from them. Between header, contents and footer are 16. Verify: a widget test that compares the places.
- [ ] AC4 Given an Item in a column with media and actions, then the media stay beside the text, and the actions stand below both, over the whole width. Verify: a widget test that compares the places.
- [ ] AC5 Given Typography in each of its ten variants and six tones, then size, line, weight, family and colour are those of the tokens. With `level` it is a heading of that level, without it a plain text. Verify: a widget test that goes over all of them.
- [ ] AC6 Given `maxLines` of 2 and a longer text, then the second line ends with an ellipsis, and a screen reader gets the whole text. Verify: a widget test.
- [ ] AC7 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC8 The styles of Card, Item, Separator and Typography use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and widget tests for what a case cannot say.

## Edge cases to pin

- A Card without title, description and action has no header and no gap for it.
- A long title beside an action wraps, and the action keeps its size.
- A Separator that stands is as high as the row around it.
- Card, Item and Separator fill the width of their parent. Typography is as wide as its text.
- A text cannot be selected here. That is a difference that the contract names (decision D90).

## Scope

Owns: Card, Item, Separator and Typography in Flutter.
Touches shared: the Flutter line of `platforms` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a Card or an Item that can be pressed (decision D48). A cut text has no Tooltip in Flutter. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
