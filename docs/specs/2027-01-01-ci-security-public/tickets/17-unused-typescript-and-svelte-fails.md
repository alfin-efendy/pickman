---
id: ci-security-public/17
type: story
title: "Unused TypeScript and Svelte code fails the check"
status: done
blocked_by: [09, 14]
covers: [R18, R19]
areas: [quality/unused-typescript]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 17: Unused TypeScript and Svelte code fails the check

## Outcome

A file, an export, a type or a dependency that nothing uses fails the check. Demo path: add an export to a file of `tools/` that nothing imports, run `bun run check quality`, and read its name.

## Why

Unused code is read, mended and tested for nothing. Spec: ci-security-public R18, R19.

## Interfaces

Consumes (exists at this ticket's base):
- The section "The part quality" in `AGENTS.md` (from 14)
- The three lock files without a known vulnerability. (from 09)

Produces (exact, because 20 builds on it):
- The gate for unused TypeScript and Svelte code in the part `quality`.

## Acceptance criteria

- [ ] AC1 Given a new export, type, file or dependency that nothing uses, then the check fails and names it. Verify: a test for each in a copy of the repository.
- [ ] AC2 Given a file that is found by its folder, such as a new check or a new writer, then the check passes. Verify: a test.
- [ ] AC3 Given the repository as it is, then the check passes. The file, the 4 dependencies and the 8 exports that are false alarms are settled in `knip.ts`, each with its reason. The others stand in the suppressions of knip. Verify: `bun run check quality`, and review of `knip.ts`.
- [ ] AC4 Given a recorded export that is taken away, then the check does not fail for the entry that is left over. Verify: a test.

## Test seam

The check as a function, run in a copy of the repository that holds one new finding.

## Edge cases to pin

- `knip.ts` names folders as entries, and not each file in them.
- Generated files, such as the look files and the icons, are not reported.
- A component is public, even when no gallery page uses one of its exports.

## Scope

Owns: the gate for unused TypeScript and Svelte, `knip.ts` and its suppressions.
Touches shared: `package.json` and `bun.lock`, after 09, and `AGENTS.md`, with a paragraph of its own.
Out of scope: taking today's unused exports away.

## Hints (may be stale)

- The list of 51 files without a configuration was wrong in every entry, because nothing imports a file that is found by its folder.

## Open questions

None.
