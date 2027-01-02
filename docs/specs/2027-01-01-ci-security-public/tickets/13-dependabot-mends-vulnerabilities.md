---
id: ci-security-public/13
type: task
title: "Dependabot opens pull requests for vulnerabilities only"
status: done
blocked_by: []
covers: [R27]
areas: [github/dependabot]
size: XS
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 13: Dependabot opens pull requests for vulnerabilities only

## Outcome

Dependabot knows the four kinds of dependencies, and opens no pull request for a mere update while the repository is private.

## Why

Two of its weekly pull requests would use more than half of the month's allowance. Spec: ci-security-public R27, D36, D37.

## Interfaces

Consumes: nothing from another ticket.

Produces (exact, because 19 builds on it):
- `.github/dependabot.yml`

## Acceptance criteria

- [ ] AC1 The file names Bun, Cargo, Pub and GitHub Actions, each weekly on Saturday, with minor and patch updates in one group. Verify: a test that reads the file.
- [ ] AC2 Each entry has `open-pull-requests-limit: 0` and a cooldown of 3 days. Verify: the same test.
- [ ] AC3 The entry for Bun leaves out `svelte`, `svelte-oldest`, `@playwright/test` and `typescript`. Verify: the same test.
- [ ] AC4 `AGENTS.md` says that these four are raised by hand, and with what. Verify: review of the text.

## Test seam

The file read as data, beside the tests of the workflows.

## Edge cases to pin

- The cooldown does not hold back a mended vulnerability.
- Both Flutter packages are covered, and only the gallery has a lock file.

## Scope

Owns: `.github/dependabot.yml`.
Touches shared: `AGENTS.md`, in its section about GitHub.
Out of scope: switching on the alerts and the security updates (19), and the limit for a public repository.

## Open questions

None.
