---
title: "pickman moves to a public repository"
spec_id: public-repository
status: superseded
size: standard
created: 2027-01-01
approved: "2027-01-01 by alfin-efendy"
approved_digest: "sha256:e40c9f76c437b4cb1cdbf3dbe4c7bc433dee569c490d53d5a26ce704c5f6e84a"
language: id
published: []
tickets: ""
tracker: ""
tracker_epic: ""
---

# pickman moves to a public repository

## Summary

The kit becomes public under the MIT licence, in a new repository that takes the name `alfin-efendy/pickman`. Its history is kept but rewritten: the owner's private e-mail address and `docs/specs/` leave every commit. The present repository stays private as `alfin-efendy/pickman-archive`.

The work starts only when every ticket of `ui-kit-foundation` is done. This spec was part of `ci-security-public` and was taken out of it, so that the CI and the gates can be finished now.

## Intent and success

The owner asked to "audit juga setting dan config repo ini di github untuk kesiapan menjadi public repo". On the way and the time he said: "nomor 2 tapi tidak di kerjakan sekarang nanti setelah semua ticket selesai".

The purpose below was put to him, and he went on without changing it. Other people may use the kit for free in their own applications, and may send issues and pull requests.

- **SC1** In the public repository, "CI Gate" answers at most 10 minutes after the start of the run. Three runs in a row show it, each for a pull request that changes `design/`, with the caches of `main` in place.
- **SC2** On the day of the move, Gitleaks reports nothing over the whole new history. No commit holds the owner's private e-mail address. OSV-Scanner reports nothing that is not accepted in writing.
- **SC3** In the public repository, GitHub blocks the merge of a pull request with a red gate. Only the bypass of the admin can still merge it.

## Goals, non-goals, anti-goals

- Goal: somebody who finds the repository knows what the kit is, what he may do with it, how to report a fault and how to report a vulnerability.
- Goal: everything that can be checked before the switch is checked before it, because nothing can be taken back afterwards.
- Non-goal: publishing to npm, pub.dev or crates.io. It stays switched off.
- Anti-goal: a force push that rewrites the present repository. On GitHub, old commits stay reachable by their hash and through the pull requests.

## Requirements

### Before the move, in the present repository

These start only when every ticket of `ui-kit-foundation` is done, `ci-security-public` is implemented and no pull request is open.

- **R1** The kit is under the MIT licence: the six `LICENSE` files, the licence fields of every manifest, and every text that says "private" or "All rights reserved" about the kit.
- **R2** `THIRD_PARTY_NOTICES.md` also holds the notices of beui-native and of the files that Flutter's template brought.
- **R3** The repository has `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, forms for a fault and for a wish, and a template for pull requests. `SECURITY.md` points to GitHub's private vulnerability reporting and names no e-mail address.
- **R4** What tools and tests read below `docs/specs/2026-12-26-ui-kit-foundation/contracts/` and `mockups/` stands in `design/approved/`. No tracked file outside `docs/specs/` names a path below `docs/specs/`. The decision records stay, and name their spec by its id without a path.

### The move

- **R5** The public repository holds the history of `main` and the version tags, rewritten. Every author and committer address of the owner is his GitHub noreply address. No commit holds `docs/specs/`, and `.gitignore` names that folder.
- **R6** The public repository is a new one called `alfin-efendy/pickman`. The present one is renamed to `alfin-efendy/pickman-archive` first, and stays private. It is set to read-only once the new one is public.
- **R7** The settings under Design are in place in the public repository.

### After the move

- **R8** The numbers of shares for a public repository are the smallest that keep SC1. `tools/ci/jobs.json` holds them.
- **R9** CodeQL runs in the public repository. A new error, or a new security alert of the level high or critical, blocks the merge through the ruleset for `main`. After the first four Saturday runs with CodeQL, the owner decides whether Semgrep stays.

## Current state

- All 998 commits carry one private e-mail address of the owner.
- Six `LICENSE` files say "This software is private".
- `docs/specs/` describes another private project. Tests and tools read its contracts and mockups.
- There is no README, no `SECURITY.md`, no guide for contributors and no template.
- There is no secret, webhook, deploy key or environment on GitHub. Rulesets answer 403 while the repository is private.
- No release and no version tag exists yet. `ui-kit-foundation` ends with the tags `v0.1.0` and `svelte-v0.1.0`.
- `ci-security-public` leaves workflows that find out themselves whether the repository is public. Once it is, they use the other numbers of shares, run CodeQL, and compare the pictures of egui on Windows for pull requests.

Sources: `exposure.md` and `github-public.md` in `docs/specs/2027-01-01-ci-security-public/research/`.

## Constraints

- The noreply address is `9900492+alfin-efendy@users.noreply.github.com`.
- Once public, Linux and Windows runners have 4 processors and 16 GB of memory, and their minutes are free. At most 20 jobs run at once.
- The versions and checksums of the scanners are those of `versions.json`.
- Each step that changes something on GitHub needs the owner's yes first.

## Approaches considered

1. **A new repository with a rewritten history (chosen).** The reasons in 998 commits stay readable, and GitHub holds no old commit. It needs a complete check of the history before the switch.
2. A new repository that starts with one commit. Rejected by the owner: the history would stand in the private archive only.
3. Open the present repository. Rejected: the address and the notes would be public at once.

## Design

No user interface, API contract or stored data is part of this work.

### Settings of the public repository

| Setting | Wanted |
|---|---|
| Actions that may run | only those of GitHub, pinned to a full SHA |
| Default token, and workflows approve pull requests | read, no |
| Runs of pull requests from outside | wait for approval, for all external contributors |
| Dependabot alerts and security updates | on |
| Dependabot version updates | on, at most 5 open pull requests for each ecosystem |
| Secret scanning and push protection | on |
| Private vulnerability reporting | on |
| Ways to merge | merge commit only; the branch is deleted after its merge |
| Ruleset for `main` | a pull request without a required review; "CI Gate" and "Security Gate" on an up-to-date branch; no force push; no deletion; the code scanning results of CodeQL, for errors and for security alerts that are high or higher. The role admin may pass it |
| Ruleset for the tags `v*` and `svelte-v*` | no change and no deletion, for everybody |
| Issues | on |
| Projects and wiki | off |
| Description and topics | filled |

### The move, step by step

1. The owner checks that two-factor authentication is on for his account. He also switches on "Keep my email addresses private" and "Block command line pushes that expose my email".
2. One pull request in the present repository does R1 to R4.
3. In a fresh clone outside every checkout, `git-filter-repo` rewrites `main` and the tags (R5). No other branch is kept.
4. That clone is checked: Gitleaks over every commit, a search for the private address in every commit and file, and a complete `bun run check` on Linux. The owner reads the list of files in the history.
5. Every existing clone and worktree, on every machine, gets the address of `pickman-archive` or is deleted.
6. The present repository is renamed to `pickman-archive`. The new `pickman` is created as private with Actions off, and `main` and the tags are pushed to it.
7. The owner looks at it, and says yes. It becomes public, and the settings are made at once, before Actions is switched on.
8. A first pull request runs both gates. Then the two rulesets are made, because GitHub offers only checks that have run.

Steps 5 to 8 need the yes of the owner for each step.

## Behaviour, edge cases and errors

- An old clone pushes to the address of the public repository. That would publish the old history. Step 5 prevents it, and the blocked address is the second barrier.
- The release pushes a commit to `main` without a pull request. The ruleset lets the owner do it, and so lets him do any direct push. He uses it for releases only.
- A rewritten commit has another hash. Hashes in old texts point to `pickman-archive`.
- The check of step 4 finds something. Nothing is pushed. The rewrite is made again from a fresh clone.
- A pull request comes from a fork. Its run waits for approval and needs no secret.
- The pull requests, runs and issues of the present repository do not move. They stay in the archive.

## Testing decisions

- The tests that ask for "All rights reserved" ask for the MIT text instead.
- A test refuses a path below `docs/specs/` in a tracked file outside that folder (R4).
- The rewritten history is checked by commands over every commit, whose output the owner gets (SC2).
- SC1 and SC3 are shown with real pull requests, which are closed without a merge.

## Rollout

The order is that of the steps under Design. The move can be undone until step 7: the new repository is deleted and the old one gets its name back. After step 7, anybody may have a copy.

This spec replaces D61 of `ui-kit-foundation`, that the repository stays private. The approved text there stays as it is.

## Decision log

D1 to D16 were decided in `ci-security-public`, where each has the number in brackets.

| # | Decision | Options | Recommended | Decided by |
|---|---|---|---|---|
| D1 | The way to a public repository (D1) | new repository with a clean history; new repository with a rewritten history; open the present one | clean history | user: "nomor 2 tapi tidak di kerjakan sekarang nanti setelah semua ticket selesai", a rewritten history |
| D2 | Licence (D2) | MIT, Apache-2.0, all rights reserved | MIT | user |
| D3 | `docs/specs/` in public (D3) | take out and keep what tools read; clean and keep; keep | take out | user: "nomor 1 tapi kita kerjakan setelah semua pekerjaan selesai" |
| D4 | Time for an answer once public (D5) | 10 minutes, 30 minutes | 10 | user |
| D5 | The ruleset and the release (D12) | the admin may pass; release by pull request | the admin may pass | user |
| D6 | Contributions from outside (D13) | issues and pull requests; issues only | both | user |
| D7 | Semgrep is looked at again once CodeQL runs (D11) | look again, leave it out | look again | user |
| D8 | The specs leave the history too, not only the newest tree (D14) | whole history, newest tree | whole history: else D3 has no effect | agent's call, shown |
| D9 | The old repository is renamed and the new one takes its name (D15) | rename, a new name | rename: every address in the documentation stays | agent's call, shown |
| D10 | Only merge commits (D29) | merge, squash, rebase | merge: all five pull requests were merged so | agent's call, shown |
| D11 | No code of conduct, no `CODEOWNERS`, no OpenSSF Scorecard (D30) | with, without | without: the first asks for a contact address, and there is one maintainer | agent's call, shown |
| D12 | `docs/specs/` is ignored by git in the public repository (D31) | ignored, tracked | ignored, until the owner decides where later specs stand | agent's call, shown |
| D13 | The moved contracts and mockups stand in `design/approved/` (D32) | there, `docs/` | there: formatting checks already leave `design/` alone | agent's call, shown |
| D14 | The author names in the history stay (D33) | keep, replace | keep: only the address was named | agent's call, shown |
| D15 | A new CodeQL finding blocks through the ruleset (D34) | ruleset, a step in the gate, report only | ruleset: GitHub compares with the base itself | agent's call, shown |
| D16 | Dependabot updates versions once the repository is public (D36) | once public, from now on | once public, because minutes are free there | agent's call, shown |
| D17 | The name of Ryuzi, another project of the owner, in three lines of code and one commit message (new here) | leave it, change the newest code, remove it from the whole history | leave it: the lines say only that it has a terminal program and uses the Rust edition 2021 | user: "Biarkan" |

## Left to the builder

- The wording of `README.md`, `CONTRIBUTING.md` and the templates.
- The description and the topics, which the owner sees before they are set.
- How the history is searched, as long as every commit and every file is read.

## Out of scope

- Publishing to a registry, a website, and GitHub Releases.
- Where specs written after the move are kept.

## Open questions

None.

## Links

- The spec this one was taken out of: `docs/specs/2027-01-01-ci-security-public/spec.md`
- The decision record: `docs/adr/0003-publish-from-a-new-repository-with-a-rewritten-history.md`
- Superseded: `docs/adr/0005-open-this-repository-with-its-whole-history.md` replaces the way to the public that this spec describes. R1, R2, R3, R7 and R9 were done in the present repository. Of them, two things were still open on 2027-01-02: the description and the topics (R7), and whether Semgrep stays (R9). R4, R5 and R6 are not done.
- Published copy: none
