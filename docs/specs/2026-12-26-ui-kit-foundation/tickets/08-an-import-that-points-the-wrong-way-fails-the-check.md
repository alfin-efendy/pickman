---
id: ui-kit-foundation/08
type: task
title: "An import that points the wrong way fails the check"
status: done
blocked_by: [02]
covers: [R1, R2]
areas: [check/layers]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 08: An import that points the wrong way fails the check

## Outcome

Values never depend on behaviour, and behaviour never depends on a component, on any platform. A package that pulls in something beyond the list of the spec fails the check as well.

## Why

Ryuzi's terminal program needs values and behaviour without egui, and an application must not get a dependency by accident. Spec: ui-kit-foundation R1, R2.

## Interfaces

Consumes (exists at this ticket's base):
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)

Produces (exact, because 27 builds on it):
- `bun run check` refuses an import from an earlier layer to a later one, and a circle of components. The layers are values, behaviour and components. The folder `theme` counts as one component. In `shared`, each unit counts as a component of its own, such as `shared/cut-text`.
- `bun run check` compares what each package pulls into an application with the table under Constraints.

## Acceptance criteria

- [ ] AC1 Given a file in `tokens` that imports from `behavior`, or one in `behavior` that imports from a component, then the check fails and names the file and the import, in Svelte, Dart and Rust. Verify: two faults for each platform in a temporary copy.
- [ ] AC2 Given two components that import each other, directly or through a third one, then the check fails and names the circle. A chain passes, such as `button`, `shared/cut-text`, `tooltip` and `shared/panel-stack`. Verify: a test with a circle of three, and one with that chain.
- [ ] AC3 Given an import of `material` or `cupertino` in the Flutter package, then the check fails and names the file. Verify: a test with one such import.
- [ ] AC4 Given a package with a dependency that the table does not name, then the check fails and names the package and the dependency. Verify: one test for each of the five packages.

## Test seam

The check, run against small folders with one fault each.

## Edge cases to pin

- A test file may import from every layer.
- In Rust a wrong layer shows as a dependency between crates. Circles of components are looked for inside `pickman-egui`.
- A gallery is not part of a package and may use every tool.

## Scope

Owns: the check of layers and of dependencies.
Touches shared: none.
Out of scope: moving any code, and rules for the galleries.

## Hints (may be stale)

- `cargo metadata` lists the dependencies of each crate.

## Open questions

None.
