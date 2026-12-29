---
id: ui-kit-foundation/04
type: story
title: "A contract that breaks its rules is refused"
status: done
blocked_by: [02]
covers: [R8, R16]
areas: [contracts]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 04: A contract that breaks its rules is refused

## Outcome

The kit reads every contract with its own reader. A contract that breaks the schema, or names something that does not exist, is refused with its place and the reason. The contracts of Button, Switch and Spinner are the first three. Demo path: write `{color.primry.fill}` into `design/components/button.json`, run `bun run check design`, and read the path of the value and the unknown name.

## Why

Three platforms are built from these files, so a mistake in one of them would be built three times. Spec: ui-kit-foundation R8, R16. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- `readTokens()` in `tools/generate/tokens.ts` (from 01)
- `accentFamily(fill, surfaces, mode)`, `contrast(a, b)` and `over(top, surface)` in `web/svelte/src/behavior/accent.ts` (from 01)
- A rule is one file in `tools/generate/rules/` that exports `refuse()` (from 01)
- The schema and the contracts of Button and Switch in `docs/specs/2026-12-26-ui-kit-foundation/contracts/` (existing).

Produces (exact, because 22 tickets build on it):
- `readContracts()` in `tools/contracts/read.ts` gives every contract of `design/components/`, checked and typed, in the order of the names.
- `branches(value)` in `tools/contracts/value.ts` lists every branch of a value: the axes with their entries, and the number, the token or `none` at its end.
- `platforms` stands in a contract on one line per platform with an empty line between them. A platform without code has the reason `Not built yet.`. A ticket that builds a platform changes only the line of that platform.
- `tools/contracts/names.ts` lists the 26 components of wave 1, in the order of their names. It marks Toast as the one that an application calls and does not place.
- `sections(platform, render)` in `tools/contracts/sections.ts` writes a list with one section for each of the 26 names. A section has a fixed first and last line, such as `// Button` and `// end of Button`. A component without a contract, or without code on that platform, has `// not built yet` between them.
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }`. The first example is also the one on the documentation page. A `name` is in lower case with hyphens. `moves` marks an example that moves for ever, and `only` names the platforms that show it.
- `tools/contracts/test/every-form.json` is a contract that uses every form of the schema once. It has each type of option, each axis, maps inside maps, each kind of movement, numbers, keys, fixtures, and roles by entry. One boolean option is called `pressed`, like the state. One part names a fill for hover, pressed and disabled, and `value` is a list while `multiple` is on.
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json`, each with a file in `design/gallery/`. All three platforms still have the reason of a platform without code.

## Acceptance criteria

- [ ] AC1 Given a contract that breaks a keyword of `component.schema.json`, then `bun run check design` fails and names the file, the path inside it and what was expected. The reader uses no npm package. Verify: one broken contract for each keyword that the schema uses.
- [ ] AC2 Given a contract that names an unknown token, axis, entry, part or fixture, then the check fails and names it. Verify: one test for each of the five.
- [ ] AC3 Given an option, a part or a value of an option whose name is reserved in the language of a platform where it exists, then the check fails and names the language. `type` in `button.json` passes, because it exists only on the web. Verify: tests with `type`, `for`, `default` and `box`.
- [ ] AC4 Given a text whose contrast on the part that its `on` names is below 4.5, then the check fails and names the part, the branch, the mode and the contrast. So it does for a part with an `on` and no text whose fill and line both stay below 3 there. The approved Button and Switch pass. Verify: two contracts with one weak colour each, and the two approved files.
- [ ] AC5 Given a file in `design/gallery/` with an unknown option or fixture, with a step that the schema does not know, or with two examples of one name for the same platform, then the check fails and names the example. Verify: one test for each of the four.
- [ ] AC6 `design/components/spinner.json` holds the options, sizes, movements, role and case of the section Spinner in `components.md`. The three gallery files show every variant, size and state, a long text and a disabled form, as far as the component has them. Verify: review of the files against `components.md` and `mockups/components.png`.
- [ ] AC7 Given a contract that one of the criteria above refuses, when `bun run generate` runs, then it ends with the same place and reason, and no file changes. Verify: a test with a broken contract that compares the files before and after.
- [ ] AC8 Given two branches that turn on two neighbouring components on one platform, and two that turn on two platforms of one contract, when each pair is merged, then git reports no conflict and both changes are there. A branch that only adds a contract changes no list. Verify: a test with `git merge-file` on a list made by `sections` and on a contract.

## Test seam

The reader as a function: a contract goes in, a typed contract or a list of refusals comes out.

## Edge cases to pin

- A fixture may use any of the 26 components. A case names a part of another component only when the contract of that component is there.
- An example reaches hover, focus and pressed with steps. The pressed state is an example whose last step is `hold`.
- In a loop, the curve runs once between two values. So the pulse of a Spinner is one movement with the values 1, 0.4 and 1 over 1400 ms.
- `on: page` means the page and a card, so both are measured.
- A colour with alpha is laid over the fill of the part below it, in the same state.
- A value that a branch leaves out is unset. The check does not measure it.
- Prettier leaves the empty lines between the platforms alone, because it skips `design/`.

## Scope

Owns: the reader and the rules for contracts and gallery files, and the first three contracts.
Touches shared: none.
Out of scope: what the generator writes from a contract (13, 14 and 15), the other 23 contracts (31 to 37), and any change to an approved value of Button or Switch.

## Hints (may be stale)

- A scratch validator for the schema and eight drafted contracts stand in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\amendment\` (`validate.mjs` and `try/`). That folder is ignored by git.
- The schema uses `$ref`, `oneOf`, `allOf`, `not`, `if` with `then` and `else`, `prefixItems`, `propertyNames` and the usual limits.

## Open questions

None.
