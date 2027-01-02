---
id: ci-security-public/19
type: task
title: "The settings on GitHub fit the gates"
status: ready-for-agent
blocked_by: [12, 13]
covers: [R31]
areas: [github/settings]
size: XS
risk: medium
human_gate: apply
runs: main-checkout
tracker_key: ""
tracker_url: ""
pr: ""
---

# 19: The settings on GitHub fit the gates

## Outcome

The repository on GitHub accepts only pinned actions of GitHub, warns about vulnerable dependencies and merges with merge commits.

## Why

Without these settings, a workflow could still use any action, and nobody would hear of a new advisory. Spec: ci-security-public R31, Settings on GitHub.

## Interfaces

Consumes (exists at this ticket's base):
- The jobs Semgrep and CodeQL of `security.yml` (from 12)
- `.github/dependabot.yml` (from 13)

Produces (exact):
- The settings of the table "Now" of the spec, in `alfin-efendy/pickman`.

## Acceptance criteria

- [ ] AC1 Given the user's yes to a row of the table, then the setting is made, and GitHub gives the wanted value back. Verify: the value before and after from `gh api`, for each row.
- [ ] AC2 Given the settings, when `security.yml` is started by hand, then it runs and is green. Verify: that run on GitHub.
- [ ] AC3 Given the alerts are on, then the user gets the list of open ones. Verify: the list in the report, compared with the four accepted notices.

## Test seam

No test: these are settings of GitHub, and the values are read back.

## Edge cases to pin

- Everything here comes after the pull request of this epic is merged, because Dependabot and a run by hand read the files on `main`.
- The user says no to a row: it stays as it is, and the report names it.
- GitHub refuses an action of a workflow: the setting goes back, and the reason is found first.

## Scope

Owns: the settings of the repository on GitHub.
Touches shared: none.
Out of scope: rulesets, secret scanning and everything else that needs a public repository.

## Open questions

None.
