---
id: ui-kit-foundation/52
type: story
title: "Card, Item, Separator and Typography in egui"
status: ready-for-agent
blocked_by: [33]
covers: [R18, R19, R20]
areas: [egui/card, egui/item, egui/separator, egui/typography]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 52: Card, Item, Separator and Typography in egui

## Outcome

An egui application arranges a page with Card and Item, parts it with Separator, and writes its texts with Typography. A row turns from side by side to one below the other when the window is narrow. Demo path: run `bun run gallery egui item`, open the example `responsive`, and change the width of the window.

## Why

Every card and every row of the settings screen is made of these. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Card, Item, Separator and Typography. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/badge.json`, `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json` (from 33)
- `design/gallery/badge.json`, `design/gallery/card.json`, `design/gallery/item.json`, `design/gallery/separator.json` and `design/gallery/typography.json` (from 33)
- `cut_text(ui, text, style, width)` in the module `shared` (from 25)
- `look.rs` in the module of a component (from 15)
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut` (from 15)
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `moving(ctx, id, target, transition, kind)` in the module `theme` (from 12)
- `part(ui, "control", &response)` (from 18)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)
- `tools/pictures/egui.ts` (from 21)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 5 tickets build on it):
- `Card::new()`, with the options of its contract.
- `Item::new(title)`, with the options of its contract.
- `Separator::new()`, with the options of its contract.
- `Typography::new(text)`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, when `bun run check rust` runs, then it exits 0. Every case that names egui passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Rust. Verify: the output of the command, and `bun run pictures egui card`, `bun run pictures egui item`, `bun run pictures egui separator` and `bun run pictures egui typography` without a difference.
- [ ] AC2 Given a window of 640, then a Card has the padding 24. Given one of 639, then it has 16. Verify: a test with the harness in both windows.
- [ ] AC3 Given a Card with a title, a description and an action, then the action stands at the end of the header, centred beside both texts, 12 away from them. Between header, contents and footer are 16. Verify: a test with the harness that compares the places.
- [ ] AC4 Given an Item in a column with media and actions, then the media stay beside the text, and the actions stand below both, over the whole width. Verify: a test with the harness that compares the places.
- [ ] AC5 Given Typography in each of its ten variants and six tones, then size, line, weight, family and colour are those of the tokens. With `level` it is a heading of that level, without it a plain text. Verify: a test with the harness that goes over all of them.
- [ ] AC6 Given `maxLines` of 2 and a longer text, then the second line ends with an ellipsis, and a screen reader gets the whole text. Verify: a test with the harness.
- [ ] AC7 Given a description in an Item, then the user can select and copy it. Verify: a test with the harness.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Card, Item, Separator and Typography use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and tests with the harness for what a case cannot say.

## Edge cases to pin

- A Card without title, description and action has no header and no gap for it.
- A long title beside an action wraps, and the action keeps its size.
- A Separator that stands is as high as the row around it.
- Card, Item and Separator fill the width of their parent. Typography is as wide as its text.
- The height of a row is known only after its first layout. No frame with wrong places may be shown.

## Scope

Owns: Card, Item, Separator and Typography in egui.
Touches shared: the egui line of `platforms` in `design/components/card.json`, `design/components/item.json`, `design/components/separator.json` and `design/components/typography.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a Card or an Item that can be pressed (decision D48), and the Tooltip of a text with `maxLines` (73). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
