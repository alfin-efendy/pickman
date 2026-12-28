---
id: ui-kit-foundation/29
type: story
title: "One command turns the repository into a version with its tags"
status: done
blocked_by: [10]
covers: [R4]
areas: [release]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 29: One command turns the repository into a version with its tags

## Outcome

One command writes the version into every package, commits it and makes two tags on the user's machine. One tag holds the repository, the other only the built Svelte package. The command pushes nothing and prints the line that does. Demo path: in a throwaway clone, run `bun run release 0.0.1`, then `git tag` and `git show svelte-v0.0.1 --stat`.

## Why

Applications take the packages by git tag, and Bun cannot read a package from a subfolder of a repository. Spec: ui-kit-foundation R4. `research/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The commands `bun run pictures`, `bun run compare` and `bun run release` start one file each in `tools/commands/` (from 02)
- `bun run check [design|web|flutter|rust]` (from 02)
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)
- The `exports` of `@pickman/svelte` give each folder of a component a path of its own, such as `@pickman/svelte/button`, by one wildcard (from 01)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)

Produces (exact, because 30 and 95 build on it):
- `bun run release <version>` makes a commit with the version in every package, the tag `v<version>` and the tag `svelte-v<version>`. Then it prints the line that pushes them.
- The tag `svelte-v<version>` has the built Svelte package at its root. Its `exports` point to the built files, while those in the repository point to the sources.

## Acceptance criteria

- [ ] AC1 Given a clean `main` with a green check, when `bun run release 0.0.1` runs, then every package carries 0.0.1, there is one new commit, and both tags exist. The output ends with the line that pushes. Verify: a test in a throwaway clone.
- [ ] AC2 Given another branch, a changed file, a red check, an existing tag or a text that is no version, then the command names the reason and changes nothing. Verify: one test for each of the five.
- [ ] AC3 Given a step that fails in the middle, such as the build of the Svelte package, then the files, the commits and the tags are as before. Verify: a test that breaks each step once.
- [ ] AC4 Given the tag `svelte-v0.0.1`, when an application installs it with Bun by a `git+file` address, then `import { Theme } from '@pickman/svelte/theme'` works. Verify: the same test, with a small application in a temporary folder.
- [ ] AC5 The command never calls `git push`. Verify: a test with a `git` that fails on `push`.

## Test seam

The command in throwaway clones of the repository.

## Edge cases to pin

- A version that is lower than the present one is refused.
- The command starts the check, and the check starts these tests. So the tests replace the check with a stub.
- The dependency of `pickman-egui` on the other two crates carries the same version.
- Until 0.1.0 the packages carry 0.0.0.

## Scope

Owns: the release command and the form of the built Svelte package.
Touches shared: the version line in the manifest of each package, only while the command runs.
Out of scope: pushing, a registry, and the version 0.1.0 itself (95).

## Hints (may be stale)

- `research/package-consumption.md` tried a tag made with `git subtree split`. It installs and imports.

## Open questions

None.
