---
id: ui-kit-foundation/15
type: task
title: "Option types and look values of egui components come from the contracts"
status: done
blocked_by: [04]
covers: [R16, R19]
areas: [generator/egui-look]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 15: Option types and look values of egui components come from the contracts

## Outcome

The options, the sizes, the colours and the movements of an egui component are written by the generator. A component that forgets an option does not compile.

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

Produces (exact, because 23 tickets build on it):
- `look.rs` in the module of a component holds its enums, such as `ButtonVariant`, and the types of its entries, such as `TabsItem`. It also holds its movements, its numbers, and one function for each property of a part, such as `control_fill`.
- The shape of a call in Rust: `new(…)` takes the required options in the order of the contract, then the value that changes as `&mut`, as in `Switch::new("Reduce motion", &mut checked).show(ui)`. Every other option is a method. `open` and content never stand in `new(…)`. A further value that changes is a method that takes `&mut`, as in `.mixed(&mut mixed)`, and the answer has `mixed_changed()`.
- `rust/crates/egui/src/components.rs` names every built component once, and `pickman_egui` exports all of them.
- `rust/gallery/src/mounts.rs` holds one function for each built component, such as `mount_button(ui, options, emit)`. It builds the component from the options of a case and uses every option once. `emit` takes each event with its value. An option of the type `content` is a parameter that a fixture fills. For Toast, the function calls `Toaster::toast(ctx, …)`. The file also lists the fixtures and the first example of each component by name.
- `rust/gallery/tests/it/cases.rs` holds one test for each built component, which calls `run_cases("button")` with its name.
- The generator writes the lists of modules in `rust/crates/egui/tests/it/` and in `rust/gallery/src/components/`. A built component has one file of its name in the first folder, for its tests with the harness, and one folder in the second.

## Acceptance criteria

- [ ] AC1 Given `tools/contracts/test/every-form.json`, when the writer runs, then its files hold every option type, every branch of every value, every movement and every number of that contract, and they compile without a warning. Verify: a test that writes the files into a temporary folder and runs the compiler of Rust on them.
- [ ] AC2 Given each contract in `design/components/`, with this platform turned on in a copy, when the writer runs, then its look file compiles by itself. Verify: a test over the folder. A later contract is covered without a change to it.
- [ ] AC3 Given a part whose value names the states hover, pressed and disabled, when several of them hold, then the value of the last one in the order of `components.md` counts. A state that the value does not name changes nothing. Verify: a test for each pair of states, on the part of the test contract that names all three.
- [ ] AC4 Given an option that is in a contract and missing in the code of its component, then `bun run check rust` fails and names the option. Verify: a test with a small component that leaves out one option.
- [ ] AC5 Given `button.json`, then the options `href` and `type` exist on the web only, and every other name has the form of its language. Verify: a test of the written names.
- [ ] AC6 Given the test contract, whose `value` is a list while `multiple` is on, then its component has two forms, as `ToggleGroup::new` and `ToggleGroup::multiple` will be. The first takes one text or none, the second a list. Verify: a test that must compile, and one that must not.

## Test seam

The writer as a function, and its files in the hands of the Rust compiler.

## Edge cases to pin

- A value along `device` takes `pointer`.
- A value along `window` changes at a width of 640 points of the egui window.
- A number or a movement with `only` is written for the platforms that it names, and for no other.
- A name that Rust reserves never reaches a file, because 04 refuses it.

## Scope

Owns: the writer of the look and the options for egui, the module list, the mounts and the list of tests.
Touches shared: none.
Out of scope: components (18 on), `run_cases` (18) and pages in the gallery (18).

## Hints (may be stale)

- Look values and option types stand in `pickman-egui` and not in `pickman-tokens`, because an application looks for `ButtonVariant` there.

## Open questions

None.
