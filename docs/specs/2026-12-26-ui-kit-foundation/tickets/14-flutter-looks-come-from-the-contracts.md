---
id: ui-kit-foundation/14
type: task
title: "Option types and look values of Flutter components come from the contracts"
status: done
blocked_by: [04]
covers: [R16, R19]
areas: [generator/flutter-look]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 14: Option types and look values of Flutter components come from the contracts

## Outcome

The options, the sizes, the colours and the movements of a Flutter component are written by the generator. A component that forgets an option does not compile.

## Why

A value in a component's code that is not in its contract is an anti-goal of the kit. Spec: ui-kit-foundation R16, R19. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `readContracts()` in `tools/contracts/read.ts` (from 04)
- `tools/contracts/names.ts` (from 04)
- `branches(value)` in `tools/contracts/value.ts` (from 04)
- `sections(platform, render)` in `tools/contracts/sections.ts` (from 04)
- `tools/contracts/test/every-form.json` (from 04)
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)

Produces (exact, because 24 tickets build on it):
- `look.g.dart` in the folder of a component holds its enums, such as `PmButtonVariant`, the classes of its entries, such as `PmTabsItem`, and a class such as `ButtonLook`. That class has one method for each property of a part, such as `controlFill`, and holds the movements and the numbers. Only names that start with `Pm` leave the package.
- The shape of a call in Dart: every option and every event is a named parameter with the name in the contract, as in `PmButton(label: 'Add command', onPress: add)`.
- `flutter/pickman/lib/src/components.g.dart` exports every built component, and `package:pickman/pickman.dart` exports that list.
- `flutter/gallery/lib/mounts.g.dart` holds one function for each built component, such as `mountButton(options, emit)`. It builds the component from the options of a case and uses every option once. `emit` takes each event with its value. An option of the type `content` is a parameter that a fixture fills. For Toast, the function calls `PmToaster.of(context).toast(…)`. The file also lists the fixtures and the first example of each component by name.

## Acceptance criteria

- [ ] AC1 Given `tools/contracts/test/every-form.json`, when the writer runs, then its files hold every option type, every branch of every value, every movement and every number of that contract, and they compile without a warning. Verify: a test that writes the files into a temporary folder and runs the compiler of Dart on them.
- [ ] AC2 Given each contract in `design/components/`, with this platform turned on in a copy, when the writer runs, then its look file compiles by itself. Verify: a test over the folder. A later contract is covered without a change to it.
- [ ] AC3 Given a part whose value names the states hover, pressed and disabled, when several of them hold, then the value of the last one in the order of `components.md` counts. A state that the value does not name changes nothing. Verify: a test for each pair of states, on the part of the test contract that names all three.
- [ ] AC4 Given an option that is in a contract and missing in the code of its component, then `bun run check flutter` fails and names the option. Verify: a test with a small component that leaves out one option.
- [ ] AC5 Given `button.json`, then the options `href` and `type` exist on the web only, and every other name has the form of its language. Verify: a test of the written names.
- [ ] AC6 Given the test contract, whose `value` is a list while `multiple` is on, then its component has two forms, as `PmToggleGroup` and `PmToggleGroup.multiple` will be. `value` is a text or null in the one and a list in the other. Verify: a test that must compile, and one that must not.

## Test seam

The writer as a function, and its files in the hands of the Dart analyzer.

## Edge cases to pin

- A value along `device` takes `touch`.
- A value along `window` takes `compact` in every window.
- A number or a movement with `only` is written for the platforms that it names, and for no other.
- The word `default` and the other reserved words of Dart never reach a file, because 04 refuses them.

## Scope

Owns: the writer of the look and the options for Flutter, the export list and the mounts.
Touches shared: none.
Out of scope: components (17 on), and pages in the gallery (17).

## Hints (may be stale)

- Dart has no wildcard for exports, so the list is generated.

## Open questions

None.
