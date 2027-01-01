# 3. Publish from a new repository with a rewritten history

- Status: superseded by 0005
- Date: 2027-01-01
- Decided by: alfin-efendy
- Spec: `docs/specs/2027-01-01-ci-security-public/spec.md`, D1

## Context

The kit becomes public once every ticket of `ui-kit-foundation` is done. All 998 commits carry a private e-mail address, and `docs/specs/` holds working notes that stay private. A rewrite in the same repository does not remove them: on GitHub, old commits stay reachable by their hash and through the pull requests.

## Decision

The history of `main` and the version tags is rewritten in a fresh clone. The owner's address becomes his GitHub noreply address, and `docs/specs/` leaves every commit. A new repository called `pickman` receives the result. The present one is renamed to `pickman-archive` and stays private.

## Options not chosen

- A new repository that starts with one commit: the easiest to check, but the history would stand in the private archive only.
- Open the present repository: the address and the notes would be public at once, and no later rewrite could take them back.

## Consequences

Every commit gets another hash, and hashes in older texts point to the archive. No old clone may push to the new repository. Nothing can be taken back once it is public, so the whole new history is checked before.
