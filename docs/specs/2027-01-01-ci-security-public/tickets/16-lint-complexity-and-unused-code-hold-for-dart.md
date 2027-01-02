---
id: ci-security-public/16
type: story
title: "Lint, complexity and unused code hold for Dart"
status: done
blocked_by: [14]
covers: [R16, R17, R18, R19]
areas: [quality/dart]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 16: Lint, complexity and unused code hold for Dart

## Outcome

Dart gets its first set of lints, a limit of complexity and a gate for unused code. Demo path: add a class that nothing uses below `flutter/pickman/lib/`, run `bun run check quality`, and read its name.

## Why

Neither Flutter package has any lint set today. Spec: ci-security-public R16, R17, R18, R19.

## Interfaces

Consumes (exists at this ticket's base):
- `productCode(root: string, endings: string[]): string[]` in `tools/quality/product.ts` (from 14)
- The section "The part quality" in `AGENTS.md` (from 14)

Produces (exact, because 20 builds on it):
- The gates for the complexity and for the unused code of Dart in the part `quality`.
- `analysis_options.yaml` in both Flutter packages, which `32-flutter-analyze` reads.

## Acceptance criteria

- [ ] AC1 Given a finding of flutter_lints in a tracked file, then `32-flutter-analyze` fails and names it. Verify: a test in a copy of the repository.
- [ ] AC2 Given a function with a cyclomatic complexity of 21 in the product code, then the check fails and names its place. Verify: a test.
- [ ] AC3 Given a declaration at the top of a file, or a whole file, that no product code uses, then the check fails and names it. Verify: a test for each.
- [ ] AC4 Given the repository as it is, then both checks pass. Each of the 32 findings of flutter_lints, and each of the 5 declarations and 2 files that only tests use, is mended or marked with its reason. Verify: `bun run check flutter quality`, and review of each mark.
- [ ] AC5 Given an application that takes `pickman`, then it gets no new package. Verify: the test of what the packages pull in, and `bun tools/outside/run.ts path`.

## Test seam

The two checks as functions, run in a copy of the repository that holds one new finding.

## Edge cases to pin

- What `pickman.dart` exports is used, even when nothing in the repository calls it.
- A mend of a lint changes no public name.
- Generated Dart files are not read for complexity and unused code.

## Scope

Owns: the lint set of both Flutter packages and the gates for Dart.
Touches shared: both `pubspec.yaml` files and the lock file of the gallery, which no other ticket of this set changes, and `AGENTS.md`, with a paragraph of its own.
Out of scope: very_good_analysis, and a limit for the length of a function.

## Hints (may be stale)

- `placePanel` has a complexity of 14 in dart_code_linter and 38 in another tool. Only the first counts.
- The check of the layers may have a list of the packages that a manifest is allowed to name.

## Open questions

None.
