---
id: ui-kit-foundation/30
type: story
title: "Three applications outside the repository use the packages"
status: done
blocked_by: [23, 24, 25, 29]
covers: [R2, R4, SC5]
areas: [outside-apps]
size: M
risk: medium
human_gate: apply
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 30: Three applications outside the repository use the packages

## Outcome

One small application per platform takes its package by path and by git tag, shows a Button and a Switch, and pulls in nothing beyond the list of the spec. Demo path: run the command that builds the three applications in a folder outside the repository, once by path and once by the tags, and start each of them.

## Why

A package that works only inside its own repository is of no use to Ryuzi. Spec: ui-kit-foundation R2, R4, SC5.

## Interfaces

Consumes (exists at this ticket's base):
- `bun run release <version>` (from 29)
- The tag `svelte-v<version>` has the built Svelte package at its root (from 29)
- `Button` from `@pickman/svelte/button` (from 23)
- `Switch` from `@pickman/svelte/switch` (from 23)
- `PmButton` (from 24)
- `PmSwitch` (from 24)
- `Button::new(label)` (from 25)
- `Switch::new(label, &mut checked)` (from 25)
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)

Produces (exact, because 95 builds on it):
- `bun tools/outside/run.ts <path|tag> [--from github]` copies the three applications to a folder outside the repository, points them at the packages by path or at a tag, builds and tests them, and lists what each pulls in. A tag comes from the local repository, and with `--from github` from there.

## Acceptance criteria

- [ ] AC1 Given `path`, then the three applications build and start, and a press on the Button turns the Switch on. Verify: the test of each application, started by the command.
- [ ] AC2 Given a tag in the local repository, then the same holds with each package taken from the tag. Verify: the command with a throwaway tag of the release command in a clone.
- [ ] AC3 Given each application with the kit and the same one without it, then the kit adds nothing but itself in Svelte and in Flutter. In Rust it adds its three crates, `egui`, and what `egui` needs. Verify: the command, which compares the two lists of `bun pm ls --all`, `flutter pub deps` and `cargo tree`.
- [ ] AC4 Given the tag `svelte-v0.0.1-try` on GitHub, then Bun installs the package from the private repository with the user's git access. Verify: the user pushes the tag with the line that this ticket prints. The command then runs with `--from github`, and its output stands in the pull request.

## Test seam

The three applications themselves, each with one test of its own.

## Edge cases to pin

- The Rust application has edition 2021, like Ryuzi.
- The Flutter application uses Material beside the kit, and no names clash.
- A path with spaces works.

## Scope

Owns: the sources of the three applications in `tools/outside/` and the command.
Touches shared: none.
Out of scope: pushing the throwaway tag, which only the user does, and deleting it on GitHub afterwards. The run against the tags of 0.1.0 belongs to 95.

## Hints (may be stale)

- It is prepared by the agent and carried out by the user, because a tag on GitHub is visible to others. Only the last criterion waits for him.

## Open questions

None.
