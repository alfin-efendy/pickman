---
id: ui-kit-foundation/16
type: story
title: "The cases of a contract run in the browser, first for Spinner"
status: done
blocked_by: [09, 10, 13]
covers: [R18, R20, R22, R25, SC4]
areas: [web/runner, web/spinner, web/gallery/components]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 16: The cases of a contract run in the browser, first for Spinner

## Outcome

Every case of a contract runs in a browser, straight from the file. Spinner is the first component: it turns, it is announced as "Loading", and its page in the gallery shows its examples. Demo path: run `bun run gallery web spinner`, then `bun run check web`, and read Spinner with its case among the passed ones.

## Why

The approach of the kit rests on one contract that all platforms pass, and this is the web's half of the proof. Spec: ui-kit-foundation R18, R20, R22, R25, SC4. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `looping(values, duration, curve)` in the folder `theme` (from 10)
- `bun run gallery web [page]` (from 10)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `web/gallery/src/every-option.svelte` (from 13)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `platforms` stands in a contract on one line per platform with an empty line between them (from 04)
- `readContracts()` in `tools/contracts/read.ts` (from 04)

Produces (exact, because 18 tickets build on it):
- The runner of the web runs every case of every contract with `"web": true` in `bun run check web`. `bun run playwright test cases --grep Button` in `web/gallery` runs one component.
- `data-part` carries the name of a part in the contract, such as `data-part="control"` or `data-part="row/large"`.
- A fixture is one file, `web/gallery/src/components/<component>/<fixture>.svelte`. It takes the options and the events of the component under test as its properties and passes them on. Another component in it stands inside an element with `data-use="field"`, the name from `uses`. `field.control` is then the part `control` in there.
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte`, between the lines `<!-- example -->` and `<!-- end of example -->`. The other examples are mounted from the file in `design/gallery/`, alone or in their fixture.
- `build/cases/web/<component>.json` lists each case of a run as passed, failed or left out, with the reason.
- `Spinner` from `@pickman/svelte/spinner`, with `size` and `label`. With `aria-hidden="true"` it is drawn and not announced.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/spinner.json`, when `bun run check web` runs, then it names Spinner with its case as passed. The gallery page `spinner` shows every example of `design/gallery/spinner.json` under its name. Verify: the output of the command, and a browser test that opens the page.
- [ ] AC2 Given a test component with one fault each, then the runner reports the fault with what the case expects and what it found. Three faults are about events: one is missing, one is too many, two are out of order. The others are one for each further key of `expect`: an option, the focus, what is visible, role, name, description, state, announcement, selected text, size, place and movement. Verify: one test for each fault.
- [ ] AC3 Given each kind of step in the schema, then the runner carries it out on a test component. `focus` shows the focus line, and `type` with "kes" gives three events. Verify: one test for each of the eight steps.
- [ ] AC4 Given a fixture that uses another component under the name `field`, then a step presses `field.control`, and an expectation finds it. Verify: a test with a trial fixture.
- [ ] AC5 Given one element for each row of the two tables in section 8 of `components.md`, then the runner reads the name of the contracts from it. Verify: one test for each row.
- [ ] AC6 Given a timer of 4000 ms that only waits, when a case without `wait` ends, then the timer has not run out. Given `wait` with 4000, then it has. Verify: a test with a component that waits.
- [ ] AC7 Given the oldest Svelte of `versions.json`, then `bun run check web` runs every case with it as well. Verify: the output names both versions.
- [ ] AC8 Given reduced motion, then Spinner stands still, and its opacity goes from 1 to 0.4 and back every 1.4 s on `inOut`. With motion it turns once per second, evenly. Verify: a unit test at 0, 350 and 700 ms.
- [ ] AC9 Given `words` of the theme with another text for `loading`, then a Spinner without a `label` is announced with that text. Verify: a test of the tree for screen readers.
- [ ] AC10 The styles of Spinner use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The runner itself, driven with test contracts and a test component of its own.

## Edge cases to pin

- Safari does not focus a button on a click and skips buttons on Tab. The runner says for a case in WebKit where the focus is, and does not force it.
- Events of other components in a fixture do not count.
- After the last step, time goes on only while something moves. A movement that loops does not count.

## Scope

Owns: the runner of the web, the pages of components in the web gallery, and Spinner.
Touches shared: `design/components/spinner.json` (the line of the web), and the generated files.
Out of scope: pictures and the sweeps over all pages (19), Button and Switch (23), and the documentation page (22).

## Hints (may be stale)

- Playwright has a clock that a test can stop and set on. Which tests run in which browser is left to the builder.

## Open questions

None.
