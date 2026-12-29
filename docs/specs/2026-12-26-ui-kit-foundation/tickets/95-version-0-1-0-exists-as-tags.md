---
id: ui-kit-foundation/95
type: task
title: "Version 0.1.0 exists as tags, and three applications use it"
status: ready-for-agent
blocked_by: [28, 30, 94]
covers: [R4, SC5]
areas: [release/first-version]
size: S
risk: medium
human_gate: apply
runs: main-checkout
tracker_key: ""
tracker_url: ""
pr: ""
---

# 95: Version 0.1.0 exists as tags, and three applications use it

## Outcome

Every package carries the version 0.1.0, and both tags are on GitHub. An application can take the kit from there. Wave 1 is done.

## Why

Ryuzi's hosts can start from a version that does not change under them. Spec: ui-kit-foundation R4, SC5, Rollout (version 0.1.0).

## Interfaces

Consumes (exists at this ticket's base):
- `bun run release <version>` (from 29)
- The tag `svelte-v<version>` has the built Svelte package at its root (from 29)
- `bun tools/outside/run.ts <path|tag> [--from github]` (from 30)
- The workflow `check` (from 28)
- The workflow `pictures-egui` (from 28)
- The workflow `ios` (from 28)
- The settings screen is accepted on the three platforms (from 94)

Produces (exact):
- The tags `v0.1.0` and `svelte-v0.1.0` on GitHub.

## Acceptance criteria

- [ ] AC1 Given the merged `main`, then the workflows `check` and `pictures-egui` pass there. When the workflow `ios` is started by hand, the Flutter cases pass on the simulator. Verify: the three runs on GitHub. The user starts the one for iOS or allows it.
- [ ] AC2 Given a clean `main` that equals the merged one on GitHub, when `bun run release 0.1.0` runs, then every package carries 0.1.0. Both tags exist on the user's laptop and not on GitHub. Verify: `git show v0.1.0 --stat`, and `git ls-remote --tags origin`.
- [ ] AC3 Given the local tags, then the three applications build, pass their tests and pull in nothing beyond the list of the spec. Verify: `bun tools/outside/run.ts v0.1.0`.
- [ ] AC4 Given the user has run the line that the release command prints, then the three applications pass against the tags on GitHub too. Verify: `bun tools/outside/run.ts v0.1.0 --from github`, its output in the report to the user.

## Test seam

No new test: the release command and the three applications have their own.

## Edge cases to pin

- Everything here comes after the pull request of this epic is merged. The release command starts only on a clean `main`, and GitHub starts a workflow by hand only when its file is on `main`.
- The run on iOS fails: no tag is made. The mend goes through a pull request of its own.
- The local tags show a mistake: before anything is pushed, both tags are deleted, and `main` goes back to the one on GitHub, without the commit of the release. The mend comes through a pull request that the user merges. Then the command runs again.

## Scope

Owns: the version 0.1.0.
Touches shared: none.
Out of scope: a registry and a public release (a non-goal of the spec), and merging the pull request, which the user does.

## Open questions

None.
