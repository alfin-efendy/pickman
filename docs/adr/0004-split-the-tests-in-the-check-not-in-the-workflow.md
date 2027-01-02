# 4. Split the tests in the check, not in the workflow

- Status: accepted
- Date: 2027-01-01
- Decided by: alfin-efendy
- Spec: `docs/specs/2027-01-01-ci-security-public/spec.md`, D9

## Context

One job on GitHub ran every check in turn and took 92 minutes for a pull request. The tests have to run on several runners. Playwright, Flutter and Bun have options of their own for that, which a workflow could call directly.

## Decision

`bun run check` splits itself, with `--only`, `--shard` and `--join`. The workflow only hands out the shares, and calls the same command that a person runs.

## Options not chosen

- The workflow calls each test tool itself: quicker to build, but the tests would start in two ways that drift apart.
- One job for each part of the check: the slowest part would set the time, and an answer within 10 minutes would need the work again.

## Consequences

The runner of the check and the test checks of three platforms have to know about shares. What the shares record has to be merged before the checks for cases, coverage and sweeps can read it. A share that failed on GitHub can be repeated on any machine with one command.
