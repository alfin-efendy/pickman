---
id: ui-kit-foundation/17
type: story
title: "The cases of a contract run in Flutter, first for Spinner"
status: done
blocked_by: [11, 14]
covers: [R18, R20, R22, R25, SC4]
areas: [flutter/runner, flutter/spinner, flutter/gallery/components]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 17: The cases of a contract run in Flutter, first for Spinner

## Outcome

Every case of a contract runs in Flutter, straight from the file. Spinner is the first component: it turns, it is announced as "Loading", and its page in the gallery shows its examples. Demo path: run `bun run gallery flutter spinner`, then `bun run check flutter`, and read Spinner with its case among the passed ones.

## Why

The approach of the kit rests on one contract that all platforms pass, and this is Flutter's half of the proof. Spec: ui-kit-foundation R18, R20, R22, R25, SC4. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `LoopingValue(vsync, values, duration, curve)` in the folder `theme` (from 11)
- `bun run gallery flutter [page]` (from 11)
- `look.g.dart` in the folder of a component (from 14)
- `flutter/pickman/lib/src/components.g.dart` (from 14)
- `flutter/gallery/lib/mounts.g.dart` (from 14)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- `platforms` stands in a contract on one line per platform with an empty line between them (from 04)
- `readContracts()` in `tools/contracts/read.ts` (from 04)

Produces (exact, because 19 tickets build on it):
- The runner of Flutter runs every case of every contract with `"flutter": true` in `bun run check flutter`. `flutter test test/cases_test.dart --name Button` in `flutter/gallery` runs one component.
- `Part('control', child: …)` in the folder `shared` marks a part with its name in the contract, such as `Part('row/large', child: …)`.
- A fixture is one function in `flutter/gallery/lib/components/<component>/<fixture>.dart`. It takes `options` and `emit`, calls the mount of the component under test, and fills its contents. Another component in it stands inside `Use('field', child: …)`, with the name from `uses`. `field.control` is then the part `control` in there.
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart`, between the lines `// example` and `// end of example`. The other examples are mounted from the file in `design/gallery/`, alone or in their fixture.
- `build/cases/flutter/<component>.json` lists each case of a run as passed, failed or left out, with the reason.
- The generator puts an unchanged copy of each contract into the assets of the Flutter gallery, byte for byte. The runner reads the copies, because a device has no folder `design/`.
- `PmSpinner`, with `size` and `label`, and `SpinnerRing` in the folder `shared`, which draws the ring alone for use inside another component.

## Acceptance criteria

- [ ] AC1 Given `"flutter": true` in `design/components/spinner.json`, when `bun run check flutter` runs, then it names Spinner with its case as passed. The gallery page `spinner` shows every example of `design/gallery/spinner.json` under its name. Verify: the output of the command, and a widget test that opens the page.
- [ ] AC2 Given a test component with one fault each, then the runner reports the fault with what the case expects and what it found. Three faults are about events: one is missing, one is too many, two are out of order. The others are one for each further key of `expect`: an option, the focus, what is visible, role, name, description, state, announcement, selected text, size, place and movement. Verify: one test for each fault.
- [ ] AC3 Given each kind of step in the schema, then the runner carries it out on a test component. `focus` shows the focus line, and `type` with "kes" gives three events. Verify: one test for each of the eight steps.
- [ ] AC4 Given a fixture that uses another component under the name `field`, then a step presses `field.control`, and an expectation finds it. Verify: a test with a trial fixture.
- [ ] AC5 Given one element for each row of the two tables in section 8 of `components.md`, then the runner reads the name of the contracts from it. Verify: one test for each row.
- [ ] AC6 Given a timer of 4000 ms that only waits, when a case without `wait` ends, then the timer has not run out. Given `wait` with 4000, then it has. Verify: a test with a component that waits.
- [ ] AC7 Given the file of the cases, then it also runs under the binding of `integration_test`, where time is real. Verify: `flutter test integration_test` in `flutter/gallery` on the Windows target.
- [ ] AC8 Given reduced motion, then Spinner stands still, and its opacity goes from 1 to 0.4 and back every 1.4 s on `inOut`. With motion it turns once per second, evenly. Verify: a unit test at 0, 350 and 700 ms.
- [ ] AC9 Given `words` of the theme with another text for `loading`, then a Spinner without a `label` is announced with that text. Verify: a test of the tree for screen readers.
- [ ] AC10 The styles of Spinner use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The runner itself, driven with test contracts and a test component of its own.

## Edge cases to pin

- Flutter has no state for busy. The semantics value is the word `loading`, and the runner reads it as busy.
- `SemanticsRole.comboBox` and `SemanticsRole.tooltip` throw in debug builds.
- The key `Space` and `Shift+Tab` are keys of a hardware keyboard.
- After the last step, time goes on only while something moves. A movement that loops does not count.

## Scope

Owns: the runner of Flutter, the pages of components in the Flutter gallery, and Spinner.
Touches shared: `design/components/spinner.json` (the line of Flutter), and the generated files.
Out of scope: pictures and the sweeps over all pages (20), Button and Switch (24), and the documentation page (22).

## Hints (may be stale)

- `tester.pump` works under both bindings. `pumpAndSettle` never ends beside a Spinner.

## Open questions

None.
