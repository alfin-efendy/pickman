---
id: ui-kit-foundation/18
type: story
title: "The cases of a contract run in egui, first for Spinner"
status: done
blocked_by: [12, 15]
covers: [R18, R20, R22, R25, SC4]
areas: [egui/runner, egui/spinner, egui/gallery/components]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 18: The cases of a contract run in egui, first for Spinner

## Outcome

Every case of a contract runs in egui, straight from the file. Spinner is the first component: it turns, it is announced as "Loading", and its page in the gallery shows its examples. Demo path: run `bun run gallery egui spinner`, then `bun run check rust`, and read Spinner with its case among the passed ones.

## Why

The approach of the kit rests on one contract that all platforms pass, and this is egui's half of the proof. Spec: ui-kit-foundation R18, R20, R22, R25, SC4. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `looping(ctx, id, values, duration, curve)` in the module `theme` (from 12)
- `bun run gallery egui [page]` (from 12)
- `look.rs` in the module of a component (from 15)
- `rust/crates/egui/src/components.rs` (from 15)
- `rust/gallery/src/mounts.rs` (from 15)
- `rust/gallery/tests/it/cases.rs` (from 15)
- The generator writes the lists of modules in `rust/crates/egui/tests/it/` and in `rust/gallery/src/components/` (from 15)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `platforms` stands in a contract on one line per platform with an empty line between them (from 04)
- `readContracts()` in `tools/contracts/read.ts` (from 04)

Produces (exact, because 18 tickets build on it):
- The runner of egui runs every case of every contract with `"egui": true` in `bun run check rust`. `cargo test --package pickman-gallery --test it cases::button` in `rust/` runs one component.
- `part(ui, "control", &response)` in the module `shared` marks a part with its name in the contract, such as `part(ui, "row/large", &response)`.
- A fixture is one function in `rust/gallery/src/components/<component>/<fixture>.rs`. It takes `ui`, `options` and `emit`, calls the mount of the component under test, and fills its contents. Another component in it is drawn inside `use_as(ui, "field", draw)`, with the name from `uses`. `field.control` is then the part `control` in there.
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs`, between the lines `// example` and `// end of example`. The other examples are mounted from the file in `design/gallery/`, alone or in their fixture.
- `build/cases/egui/<component>.json` lists each case of a run as passed, failed or left out, with the reason.
- `Spinner`, with `size` and `label`, and `spinner_ring(ui, rect, color)` in the module `shared`, which draws the ring alone for use inside another component.

## Acceptance criteria

- [ ] AC1 Given `"egui": true` in `design/components/spinner.json`, when `bun run check rust` runs, then it names Spinner with its case as passed. The gallery page `spinner` shows every example of `design/gallery/spinner.json` under its name. Verify: the output of the command, and a test that opens the page.
- [ ] AC2 Given a test component with one fault each, then the runner reports the fault with what the case expects and what it found. Three faults are about events: one is missing, one is too many, two are out of order. The others are one for each further key of `expect`: an option, the focus, what is visible, role, name, description, state, announcement, selected text, size, place and movement. Verify: one test for each fault.
- [ ] AC3 Given each kind of step in the schema, then the runner carries it out on a test component. `focus` shows the focus line, and `type` with "kes" gives three events. Verify: one test for each of the eight steps.
- [ ] AC4 Given a fixture that uses another component under the name `field`, then a step presses `field.control`, and an expectation finds it. Verify: a test with a trial fixture.
- [ ] AC5 Given one element for each row of the two tables in section 8 of `components.md`, then the runner reads the name of the contracts from it. Verify: one test for each row.
- [ ] AC6 Given a timer of 4000 ms that only waits, when a case without `wait` ends, then the timer has not run out. Given `wait` with 4000, then it has. Verify: a test with a component that waits.
- [ ] AC7 Given the step of the harness, 0.25 s, then a case with `wait` of 50 still sees the state after 50 ms. Verify: a test with a component that counts its time.
- [ ] AC8 Given reduced motion, then Spinner stands still, and its opacity goes from 1 to 0.4 and back every 1.4 s on `inOut`. With motion it turns once per second, evenly. Verify: a unit test at 0, 350 and 700 ms.
- [ ] AC9 Given `words` of the theme with another text for `loading`, then a Spinner without a `label` is announced with that text. Verify: a test of the tree for screen readers.
- [ ] AC10 The styles of Spinner use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The runner itself, driven with test contracts and a test component of its own.

## Edge cases to pin

- The harness panics after four steps when something still moves, so a loop needs steps that are counted.
- A control without a name fails the harness by itself.
- The `id` of a part changes with its place, so a part is found by its mark.
- After the last step, time goes on only while something moves. A movement that loops does not count.

## Scope

Owns: the runner of egui, the pages of components in the egui gallery, and Spinner.
Touches shared: `design/components/spinner.json` (the line of egui), and the generated files.
Out of scope: pictures and the sweeps over all pages (21), Button and Switch (25), and the documentation page (22).

## Hints (may be stale)

- The fonts of the kit have to be installed in the harness before its first frame.
- Two worktrees must not share a Cargo `target` folder: Cargo then runs the tests of the other one.

## Open questions

None.
