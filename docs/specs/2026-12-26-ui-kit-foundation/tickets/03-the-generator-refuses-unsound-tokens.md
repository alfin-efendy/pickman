---
id: ui-kit-foundation/03
type: story
title: "The generator refuses unsound tokens and keeps `DESIGN.md` in step"
status: done
blocked_by: [02]
covers: [R7, R8]
areas: [generator/rules, design-system]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 03: The generator refuses unsound tokens and keeps `DESIGN.md` in step

## Outcome

A wrong token never reaches a platform. The generator writes nothing and says which token is wrong and why. `DESIGN.md` stands at the root of the repository, and its values come from the tokens. Demo path: set `color.mutedForeground` in light to `#9a9a9a`, run `bun run generate`, and read the pair of colours, its contrast and its minimum.

## Why

The contrast and the names are promises of the kit, so a machine has to keep them. Spec: ui-kit-foundation R7, R8.

## Interfaces

Consumes (exists at this ticket's base):
- `readTokens()` in `tools/generate/tokens.ts` (from 01)
- `accentFamily(fill, surfaces, mode)`, `contrast(a, b)` and `over(top, surface)` in `web/svelte/src/behavior/accent.ts` (from 01)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)
- A rule is one file in `tools/generate/rules/` that exports `refuse()` (from 01)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)

Produces (exact, because 10, 11 and 12 build on it):
- `DESIGN.md` at the root. The generator writes `colors`, `typography`, `rounded`, `spacing` and `springs` of its front matter. The check compares the values in `motion` and `components` with the tokens.

## Acceptance criteria

- [ ] AC1 Given a token that only `light` holds, a name outside the word list, a name of digits only, or a name that is reserved in Dart or Rust, when `bun run generate` runs, then it ends with an error that names the token and the rule. No file changes. Verify: one test for each of the four faults.
- [ ] AC2 Given a pair of colours from the table under Constraints that falls below its minimum, in light or in dark, then the error names both colours, the surface, the contrast and the minimum. Every pair of the table is measured. Verify: a test that lowers one colour for each row of the table, and a test that counts the pairs.
- [ ] AC3 Given the token files of the spec, then the five generated groups in `DESIGN.md` equal those of the approved file, character for character. Verify: a test that compares the two front matters.
- [ ] AC4 Given a duration in `motion` or a colour in `components` of `DESIGN.md` that no token has, then `bun run check design` fails and names the entry. Verify: one test for each group.
- [ ] AC5 `DESIGN.md` stands at the root with the text of the approved file, and the lint finds no error in it. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and a comparison of the text below the front matter.

## Test seam

The rules as functions: tokens go in, refusals come out.

## Edge cases to pin

- A colour with alpha is laid over its surface before it is measured, and the result is rounded to 8 bits.
- `mutedForeground` on `card` under `pressed` is not measured. It is the exception that the table names.
- A contrast of 4.499 is refused. The value is not rounded before it is compared.

## Scope

Owns: the rules for tokens, the word list for their names, and `DESIGN.md`.
Touches shared: none.
Out of scope: rules for contracts (04), and any change to a value or to the text of `DESIGN.md`.

## Open questions

None.
