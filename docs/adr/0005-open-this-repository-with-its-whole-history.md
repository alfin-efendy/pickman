# 5. Open this repository with its whole history

- Status: accepted
- Date: 2027-01-01
- Decided by: alfin-efendy
- Spec: `docs/specs/2027-01-01-public-repository/spec.md`, D1, from which this departs

## Context

0003 had decided that this repository stays private for good, and that a new one receives a rewritten history once every ticket of `ui-kit-foundation` is done. A private repository has a limited number of free minutes on GitHub Actions each month. That limited the work on the CI and its gates, which needs many runs. A public repository has no such limit on the standard runners.

## Decision

This repository, `alfin-efendy/pickman`, is public as it is, with its whole history. The owner opened it on 2027-01-01. This record replaces 0003.

## Options not chosen

- The way of 0003, a new repository with a rewritten history: the private address and the working notes would stay out of sight. But it waits for the other tickets, and until then the limit would stay.

## Consequences

Everybody can read the private e-mail address in the commits and the notes in `docs/specs/`. Neither can be taken back: a later rewrite does not reach the copies that others have made.

No hash and no address changes, so no clone has to move.

The spec `public-repository` is superseded, because it describes the way of 0003. What does not depend on that way was done in this repository: the MIT licence, the notices, the documents for visitors, the settings on GitHub and CodeQL. The rest is not done: `docs/specs/` stays where it is, and no history is rewritten.
