# github-public: what changes when alfin-efendy/pickman becomes public

Pages read 2027-01-01. D = https://docs.github.com/en, A = `repos/alfin-efendy/pickman`.

## Answer
- **Visible:** code, history, Actions logs; anyone can fork. Stars and watchers are erased, push rulesets disabled, private forks detached (none today). [D/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility] Today: 3 branches, 5 PRs, 18 runs, 1 artifact; retention 90 days, the public maximum.
- **Free:** standard runners, rulesets, branch protection, Dependabot, secret scanning, CodeQL, dependency review, attestations. [D/code-security/getting-started/github-security-features; D/billing/concepts/product-billing/github-actions]
- **Not all on by default:** secret scanning runs automatically; dependency graph, Dependabot alerts and repository push protection do not. [D/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository]
- **No open source licence is allowed:** others may view and fork, and "use, display, perform and reproduce" through GitHub only (ToS D.5, https://docs.github.com/en/site-policy/github-terms/github-terms-of-service). OpenSSF Baseline L1 (OSPS-LE-02) and Best Practices `floss_license` would fail. [https://baseline.openssf.org/versions/2026-02-19.html; https://www.bestpractices.dev/en/criteria/0]
- **No merge queue:** organisation repositories only. [D/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue]

## Details for the spec

"After" = needs public.

| Setting | Today | Target per guidance | Endpoint | When |
|---|---|---|---|---|
| Visibility | private | public | `gh repo edit --visibility public --accept-visibility-change-consequences` | switch |
| Default token | read, cannot approve PRs | keep | `PUT A/actions/permissions/workflow` | done |
| SHA pinning required | false | true (workflows already pin) | `PUT A/actions/permissions` `sha_pinning_required` | before |
| Allowed actions | all | selected | same, then `/selected-actions` | before |
| Fork PR approval | 422 while private | `all_external_contributors` (strictest; default `first_time_contributors`) | `PUT A/actions/permissions/fork-pr-contributor-approval` `approval_policy` | after |
| Dependency graph, alerts | off | on | `PUT A/vulnerability-alerts` | before or after |
| Security updates | off | on | `PUT A/automated-security-fixes` | after alerts |
| Version updates | no file | `.github/dependabot.yml`: `bun`, `cargo`, `pub`, `github-actions` | file | before |
| Secret scanning, push protection | unavailable | enabled | `PATCH A` `security_and_analysis` | after |
| Private vulnerability reporting | 404 | on | `PUT A/private-vulnerability-reporting` | after |
| CodeQL | off | default setup: actions, JS/TS, Rust | `PATCH A/code-scanning/default-setup` | after |
| Ruleset on main | 403 | no deletion or force push, PR, required check `check` | `POST A/rulesets` | after |
| Immutable releases | off | on, if GitHub Releases are used | `PUT A/immutable-releases` | either |
| PR creation | `all` | owner's choice | `PATCH A` `pull_request_creation_policy` (field read; write unverified) | after |

REST: D/rest/.

**Order:** (1) check history and logs, delete unwanted runs and branches; add files; set Actions settings. (2) Switch. (3) At once: fork approval, secret protection, Dependabot, reporting, CodeQL. (4) Ruleset after `check` has reported (required checks must have passed in the last 7 days).

**Exposure.** Rewritten commits stay reachable by SHA and PR refs; rotate a leaked secret first. [D/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository]

**Runners** (D/actions/reference/runners/github-hosted-runners; .../limits):
- Linux, Windows: 4 cores, 16 GB, 14 GB SSD. macOS arm64: 3 cores, 7 GB, 14 GB.
- 20 concurrent jobs, 5 macOS. Cache 10 GB, evicted after 7 days unused. Free artifact allowance 500 MB.

**Fork PRs.**
- `pull_request`: read-only token, no secrets. [D/actions/reference/workflows-and-actions/events-that-trigger-workflows]
- `pull_request_target` skips approval and has secrets; no workflow here uses it. [D/actions/reference/security/securely-using-pull_request_target]
- PR caches are isolated; low-trust triggers cannot write the default branch's cache. [D/actions/reference/workflows-and-actions/dependency-caching]
- No self-hosted runners (today 0); pass untrusted text through `env`. [D/actions/reference/security/secure-use]

**Required checks.** A skipped job counts as success; a workflow skipped by path filter stays pending. [D/pull-requests/reference/status-checks; D/actions/how-tos/manage-workflow-runs/skip-workflow-runs] An aggregate job gives one stable name over matrix jobs (inference); it needs `if: always()` to test `needs.*.result`. `check.yml`: one job, no path filter.

**Release conflict.** AGENTS.md has the user push the release commit to `main`. A PR or check rule blocks that without an admin bypass (`actor_type: RepositoryRole`). OSPS-AC-03.01 asks that direct commits be prevented.

**Files.** GitHub reads `.github/`, root, `docs/`: SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, SUPPORT.md, PR template, CODEOWNERS; issue forms only `.github/ISSUE_TEMPLATE/`. [D/communities/setting-up-your-project-for-healthy-contributions/creating-a-default-community-health-file] Baseline L1 also wants contribution, defect reporting and security contacts documented.

**Scorecard** (https://github.com/ossf/scorecard/blob/main/docs/checks.md): SECURITY.md, read-only tokens, pinned actions, update tool, SAST, branch protection. One collaborator cannot earn review points.

**Gaps.** No CodeQL for Dart. Dependabot has no `bun` security updates, and the dependency graph table has no Bun row, so expect no alerts from `bun.lock` (inference).

## Not found
- Whether artifact storage is free for public repositories (billing page says nothing).
- Immutable releases plan terms.
- Current docs for restricting PR creation.
- Whether CodeQL default setup picks up Rust: docs list Rust; the REST `languages` enum read does not.

## Questions for the user
- Keep "All rights reserved", knowing the OpenSSF licence criteria then fail?
- Accept outside issues and PRs, or restrict them?
- May an admin bypass the `main` ruleset for releases?
- Are logs, the artifact, all branches and commit author details fit to publish?
- Is two-factor authentication on for the account (OSPS-AC-01)?
