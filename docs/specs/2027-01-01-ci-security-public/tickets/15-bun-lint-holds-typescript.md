---
id: ci-security-public/15
type: story
title: "Lint and complexity hold for TypeScript"
status: done
blocked_by: [14]
covers: [R16, R17, R19]
areas: [quality/typescript]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 15: Lint and complexity hold for TypeScript

## Outcome

A warning of `bun lint` or a function that is too complex fails the check. Demo path: add an unused disable comment or an `any` to a file of `tools/`, run `bun run check quality`, and read the place and the rule.

## Why

TypeScript has no lint today, and nothing stops a function from growing. Spec: ci-security-public R16, R17, R19.

## Interfaces

Consumes (exists at this ticket's base):
- `productCode(root: string, endings: string[]): string[]` in `tools/quality/product.ts` (from 14)
- The section "The part quality" in `AGENTS.md` (from 14)

Produces (exact, because 20 builds on it):
- The gate for the lint and the complexity of TypeScript in the part `quality`.

## Acceptance criteria

- [ ] AC1 Given a function with a cyclomatic complexity of 21 in the product code, then the check fails and names its place. One with 20 passes. Verify: a test in a copy of the repository.
- [ ] AC2 Given one warning of a default rule in a tracked TypeScript file, then the check fails and names the rule. Verify: a test.
- [ ] AC3 Given the repository as it is, then the check passes. Each of the 27 warnings and 10 functions of today is mended, or has a comment that switches off that one rule and gives the reason. Verify: `bun run check quality`, and review of each comment.

## Test seam

The check as a function, run in a copy of the repository that holds one new finding.

## Edge cases to pin

- A function of a test may be more complex than 20. The default rules hold for tests too.
- Generated files are not read.
- A mend changes no behaviour, and the tests of the file show it.

## Scope

Owns: the gate for TypeScript, and the comments it needs.
Touches shared: `AGENTS.md`, with a paragraph of its own in the section of 14.
Out of scope: rules that need types, `.svelte` files, and Prettier.

## Hints (may be stale)

- `bun lint --no-script --rule 'complexity: [error, 20]' -f json <files>` gave the numbers of the spec.

## Open questions

None.
