---
id: ui-kit-foundation/28
type: task
title: "GitHub runs the check on pull requests and on `main`"
status: done
blocked_by: [09, 19, 20, 21]
covers: [R6, R28]
areas: [ci]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 28: GitHub runs the check on pull requests and on `main`

## Outcome

A pull request shows whether the repository is sound, with the same command that a person runs. Nothing runs on other pushes, and no paid minute is needed.

## Why

The pictures of the web and Flutter need Linux and those of egui Windows, and iOS can be tested nowhere else. Spec: ui-kit-foundation R6, R28, Rollout (continuous integration).

## Interfaces

Consumes (exists at this ticket's base):
- `bun run check [design|web|flutter|rust]` (from 02)
- `versions.json` (from 02)
- `bun run check` compares the pictures of the system it runs on and names the platforms that it left out (from 09)
- `tools/pictures/setup-linux.sh` (from 09)
- `tools/pictures/web.ts` (from 19)
- `tools/pictures/flutter.ts` (from 20)
- `tools/pictures/egui.ts` (from 21)
- The runner of Flutter runs every case of every contract with `"flutter": true` in `bun run check flutter` (from 17)

Produces (exact, because 95 builds on it):
- The workflow `check` runs `bun run check` on Linux for every pull request and for `main`, with the pictures of the web and Flutter.
- The workflow `pictures-egui` runs `bun run check rust` on Windows for `main`.
- The workflow `ios` starts by hand only and runs the Flutter cases on an iOS simulator on macOS.

## Acceptance criteria

- [ ] AC1 Given the workflow files, then the events are pull requests, `main` and a start by hand, and a newer run of a branch cancels the older one. A push to another branch starts nothing. Verify: a test in `tools/` that reads the files, and the list of runs on GitHub once the pull request is open.
- [ ] AC2 Given a runner of GitHub, then it installs exactly the versions of `versions.json`. Verify: a test that finds no other version number in the workflow files.
- [ ] AC3 Given a picture that is new or differs, then the run fails and offers the new picture, the accepted one and the difference as a download. Verify: the steps of the workflow, run once in `my-ubuntu` with a changed picture.
- [ ] AC4 Given the pictures that `my-ubuntu` made, then a runner of GitHub with Linux makes the same ones. Verify: the run of the pull request of this epic. Until it exists, the pull request says that this is open. Whether a runner with Windows makes the same pictures of egui shows only on `main`, and it says that too.
- [ ] AC5 Given a run that hangs, then it ends after a time limit. Each job has one. Verify: the test that reads the files.

## Test seam

The workflow files as data. What they start is `bun run check`, which has its own tests.

## Edge cases to pin

- The free allowance is $12 a month: about 2,000 minutes of Linux, 1,200 of Windows or 193 of macOS.
- A workflow does not install egui's pictures on Linux, so the check there says that it left them out.
- No secret is needed. The workflows read the repository and write nothing.

## Scope

Owns: the workflow files.
Touches shared: none.
Out of scope: pushing anything, publishing, and builds for a store. This ticket makes no run on GitHub, because the branch is not pushed yet.

## Hints (may be stale)

- When the pictures of GitHub differ from those of `my-ubuntu`, a container with the same Ubuntu 24.04 brings both together.

## Open questions

None.
