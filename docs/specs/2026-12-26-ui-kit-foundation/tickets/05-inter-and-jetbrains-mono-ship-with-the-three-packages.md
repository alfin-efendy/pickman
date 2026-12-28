---
id: ui-kit-foundation/05
type: task
title: "Inter and JetBrains Mono ship with the three packages"
status: done
blocked_by: [02]
covers: [R2]
areas: [fonts]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 05: Inter and JetBrains Mono ship with the three packages

## Outcome

Every platform draws its texts with the same two fonts, taken from its own package. An application needs no download and no font of the system.

## Why

The theme on each platform needs the fonts, and pictures would differ without them. Spec: ui-kit-foundation R2, Constraints (fonts).

## Interfaces

Consumes (exists at this ticket's base):
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)
- The entry files of the packages already name every module of this plan, each with an empty file behind it (from 01)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)

Produces (exact, because 10, 11 and 12 build on it):
- `@pickman/svelte/fonts.css` declares the families `Inter` and `JetBrains Mono` from WOFF2 files inside the package.
- The Flutter package `pickman` declares the families `Inter` and `JetBrains Mono`, which a text style names with `package: 'pickman'`.
- `pickman_tokens::fonts::INTER` and `pickman_tokens::fonts::JETBRAINS_MONO` are the bytes of the two fonts.

## Acceptance criteria

- [ ] AC1 Given the cut fonts, then each has a glyph for every letter of Latin, Latin Extended, Greek and Cyrillic, for general punctuation and for the currency signs that its original has. "…", "•", "€" and "₫" are among them. Verify: a test that reads the character table of the cut files and compares it with the original.
- [ ] AC2 Given the axis of weight in Inter, then the weights 400, 500 and 600 look different in all three forms. Verify: a test that reads the axis, and one text in three weights per platform.
- [ ] AC3 Given the digits of Inter with figures of equal width switched on, then all ten have the same width. Verify: a test that reads the feature `tnum` of the cut file.
- [ ] AC4 `design/fonts/` holds the versions of the originals, both licence files and the command that cut them. `THIRD_PARTY_NOTICES.md` names both fonts. Verify: running the command again gives the same bytes.
- [ ] AC5 Given a licence that reserves the name of its font, then the cut font carries another name. Without such a sentence it keeps its name. Verify: review of the two licence files.

## Test seam

The cut files themselves, read by a test in `tools/`.

## Edge cases to pin

- The Rust crate embeds the fonts, so their size counts there. Inter alone is 877 kB before the cut.

## Scope

Owns: the font files, their licences and the way they reach each package.
Touches shared: `THIRD_PARTY_NOTICES.md` (one section for each font).
Out of scope: choosing fonts at run time with `fonts` in the theme (10, 11 and 12).

## Hints (may be stale)

- The cut is made once and committed. A tool that is not a dependency of the repository may make it, such as `pyftsubset` or `hb-subset`.

## Open questions

None.
