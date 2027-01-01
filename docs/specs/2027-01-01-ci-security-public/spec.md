---
title: "CI in parallel, quality and security gates, and the move to a public repository"
spec_id: ci-security-public
status: approved
size: standard
created: 2027-01-01
approved: "2027-01-01 by alfin-efendy"
approved_digest: "sha256:6aefbb60d244bc88d49667e4320c3f1a3207cac1585e8afaaa4c7cf12823d551"
language: id
published: []
tickets: ""
tracker: ""
tracker_epic: ""
---

# CI in parallel, quality and security gates, and the move to a public repository

## Summary

A pull request now waits 92 minutes for one job that runs every check in turn. This work splits that job over several runners, so that the answer comes within 30 minutes while the repository is private and within 10 minutes once it is public. It adds gates for duplicated code, complexity, lint and unused code to `bun run check`, and a second workflow that looks for vulnerable dependencies, secrets and unsafe code. Two checks, "CI Gate" and "Security Gate", sum up each pull request.

It also prepares the move to a public repository under the MIT licence. The move itself happens only after all tickets of `ui-kit-foundation` are done.

## Intent and success

The owner asked for "membuat pipeline CI dan security (lint, code duplicataion, code complexity, unused/ dead code, osv, semgrep, atau lain nya lo coba research)", with the tests split "menjadi beberapa test runner agar berjalan pararel". He also asked to "audit juga setting dan config repo ini di github untuk kesiapan menjadi public repo".

The purpose below was put to him, and he went on without changing it. Other people may use the kit for free in their own applications, and may send issues and pull requests.

- **SC1** Three trial pull requests turn "CI Gate" red: one breaks a browser test, one adds a copy of 10 lines of product code, one adds an export that nothing uses. A fourth without a fault turns it green.
- **SC2** A trial pull request that adds a made-up secret turns "Security Gate" red, and the log does not show the value.
- **SC3** A trial pull request that adds a dependency version with a published vulnerability turns "Security Gate" red.
- **SC4** While the repository is private, "CI Gate" answers at most 30 minutes after the start of the run. Three runs in a row show it, each for a pull request that changes `design/`, with the caches of `main` in place.
- **SC5** Once the repository is public, "CI Gate" answers at most 10 minutes after the start, shown in the same way.
- **SC6** On the day of the move, Gitleaks reports nothing over the whole new history. No commit holds the owner's private e-mail address. OSV-Scanner reports nothing that is not accepted in writing.
- **SC7** In the public repository, GitHub blocks the merge of a pull request with a red gate. Only the bypass of the admin can still merge it.

## Goals, non-goals, anti-goals

- Goal: what fails in "CI Gate" can be repeated with one `bun run check` command on a person's machine.
- Goal: the same workflow files before and after the move. They find out themselves whether the repository is public.
- Non-goal: publishing to npm, pub.dev or crates.io. It stays switched off.
- Non-goal: the iOS workflow, which still starts by hand.
- Anti-goal: a green gate although a test was skipped, lost or never assigned to a job.
- Anti-goal: a second way to run the tests, known only to the workflow.
- Anti-goal: an automatic retry of a failed test. It hides the failure and keeps its cause.

## Requirements

### The check can be split

- **R1** `bun run check` prints the seconds of each check beside its name.
- **R2** `bun run check --only <check>` runs one check, named as its file without `.ts`. With `--shard <i>/<n>` it runs one of `n` shares of that check. Without these options the command works as before.
  - Given `--only 24-web-browser --shard 2/4`, then the same tests run on a person's machine and on GitHub.
  - Given a check that does not exist, a check that cannot be split, or a share outside `1/n` to `n/n`, then the command ends with 2 and names the fault.
- **R3** These four checks can be split: `23-web-tests`, `24-web-browser`, `33-flutter-tests` and `43-rust-tests`. Each test belongs to exactly one share, and a sweep belongs to one share as a whole.
- **R4** `bun run check [part…] --join <folder>` merges the records that the shares wrote below `build/cases/` and `build/sweeps/`. Then it runs the checks that read them: `29-web-cases`, `29-web-coverage`, `38-flutter-cases`, `39-flutter-coverage`, `48-rust-cases`, `49-rust-coverage` and `49-rust-sweeps`. With parts named, it runs only the checks of those parts.
  - Given a case that no share recorded, then the join fails and names the case.
  - Given a case that two shares recorded with different results, then the failed result counts.
- **R5** The check has a fifth part, `quality`, which holds the gates of R15 to R18. `bun run check` runs it with the other four, and `bun run check quality` runs it alone.
  - Two tools keep their present checks: Clippy counts complexity in `42-rust-clippy`, and `flutter analyze` reads flutter_lints in `32-flutter-analyze`.
- **R6** With `PICKMAN_EVERY_TOOL=1` in the environment, a test fails when the tool or the package that it needs is missing. Every job of CI sets it. Without it the test is skipped, as today.
  - This holds for `testNeeding` and for the test in `tools/repository/design-md.test.ts` that needs `@google/design.md`.
  - A test for another system or another browser is still skipped.

### CI

- **R7** The workflow `ci.yml` replaces `check.yml`. It starts for a pull request, for a push to `main` and by hand. It ends in the job "CI Gate".
- **R8** The job Plan decides which jobs run and into how many shares a check is split. It reads the event, the changed paths and whether the repository is private. Both paths of a moved file count.

  | Changed paths | What runs |
  |---|---|
  | only below `docs/specs/`, and none in a folder `contracts/` or `mockups/` there | `bun run check design` |
  | the row above, and otherwise only below one of `web/`, `flutter/` or `rust/` | Static, Tool tests and the jobs of that platform |
  | anything else, or the paths cannot be found out | everything |

- **R9** "CI Gate" is green only when every job that had to run succeeded and the join of R4 passed.
  - A skipped job counts as passed only when Plan said that it need not run.
  - A failed or cancelled job turns the gate red.
  - The join names the parts whose tests Plan selected, so that it asks for no record of another platform.
- **R10** One file assigns each check to one job. A check that the file does not name runs in a job of its own called Rest. A test refuses a check that stands in two jobs.
- **R11** A push to `main` runs Static and compiles the Rust workspace with its tests. It does not run the tests again. It saves the caches that pull requests read. `pictures-egui.yml` stays as it is: it runs the part `rust` on Windows for `main`, the only run of the Rust tests on that system.
- **R12** A run by hand runs everything, on the chosen branch.
- **R13** A pull request that runs everything uses at most 130 billed Linux minutes over both workflows while the repository is private.
- **R14** A failed job of `ci.yml` prints the one `bun run check` command that repeats it. A failed job of `security.yml` prints the command line and the version of its tool. A job whose pictures are new or differ offers them as a download, as today.

### Quality gates

What exists on the day a gate starts does not block. jscpd and knip record it in their baselines. A finding of any other gate is mended, or marked with a comment that gives the reason. What is new fails.

- **R15** Duplicated code: a copy of at least 5 lines and 70 tokens in the product code of TypeScript, Svelte, Dart or Rust fails, unless the baseline names it. The message names both places.
- **R16** Complexity: a function of the product code above these limits fails. Clippy reads the tests in the same run, so its limit holds for them too.

  | Language | Measure | Limit | Above it today |
  |---|---|---|---|
  | Rust | cognitive complexity, by Clippy | 15 | 0 |
  | TypeScript | cyclomatic complexity, by `bun lint` | 20 | 10 |
  | Dart | cyclomatic complexity, by dart_code_linter | 20 | 0 |

- **R17** Lint: `bun lint` with its default rules and `flutter analyze` with flutter_lints report no error and no warning. Clippy stays as it is.
- **R18** Unused code fails:
  - files, exports, types and dependencies of TypeScript and Svelte, by knip;
  - files and top-level declarations of Dart, by dart_code_linter;
  - crates that no code uses, and Rust files that no module names, by cargo-shear.
- **R19** An accepted finding carries a reason. It stands in a comment beside the code, or in the configuration where the tool has no comment. Only the baselines of jscpd and knip, which those tools write themselves, hold entries without one. An entry added to them later is explained in the pull request.

### Security gates

- **R20** The workflow `security.yml` starts for a pull request, for a push to `main`, every Saturday at 01:30 UTC and by hand. It ends in the job "Security Gate", which follows the rule of R9.
  - A scanner that read nothing fails its job. Each job checks that the tool names what it was given: the three lock files, the workflow files or the commits.
- **R21** OSV-Scanner reads `bun.lock`, `flutter/gallery/pubspec.lock` and `rust/Cargo.lock`. A published vulnerability fails.
  - It runs for a pull request or a push that changes one of these files, a package manifest, its own configuration or `security.yml`. It also runs on every Saturday and by hand.
  - An accepted advisory names its id, the reason and the date on which somebody looks at it again. After that date it fails.
- **R22** cargo-deny fails for a crate with a licence outside the list under Constraints, for a source other than crates.io and for a yanked version. It runs when R21 does. It does not read advisories, so that only one list of accepted advisories exists.
- **R23** Gitleaks reads the whole tree, and the commits that a pull request adds. A finding fails, and the log never shows the value.
- **R24** zizmor and actionlint read every workflow file on every run. A finding fails.
- **R25** Semgrep reads TypeScript and Rust. In a pull request, only a finding that the base does not have fails. For `main`, on Saturday and by hand it reports everything and fails for none.
- **R26** CodeQL reads TypeScript, Rust and the workflows, as soon as the repository is public. While it is private the job is skipped, and the gate accepts that only then.
  - The job fails when the analysis breaks down.
  - A new error, or a new security alert of the level high or critical, blocks the merge through the ruleset for `main`.
  - After the first four Saturday runs with CodeQL, the owner decides whether Semgrep stays.
- **R27** Dependabot reads the dependencies of Bun, Cargo, Pub and GitHub Actions every Saturday. Minor and patch updates of one ecosystem come in one pull request. A version is at least 3 days old, unless it mends a vulnerability.
  - While the repository is private, it opens pull requests only for vulnerabilities, with `open-pull-requests-limit: 0`. The limit becomes 5 once the repository is public.
  - It leaves out `svelte`, `svelte-oldest`, `@playwright/test` and `typescript`, because `versions.json` or a patch has to change with them. R21 still reports a vulnerability in them.
- **R28** No workflow uses a secret or the event `pull_request_target`. The token of each workflow is `contents: read`. Only the CodeQL job also gets `security-events: write`. Every action is pinned to a commit, and every downloaded tool is compared with a SHA-256.

### Before the gates count

- **R29** The oldest supported Svelte is 5.55.7, in `versions.json`, in `svelte-oldest` and in `peerDependencies`, where it reads `^5.55.7`.
- **R30** `rust/Cargo.lock` holds `zbus` 5.19.3 and `zvariant` 5.15.3 or later.
- **R31** The settings of the table "Now" under Design are in place. The owner says yes to each change before it is made.

### The move to a public repository

These start only when every ticket of `ui-kit-foundation` is done and no pull request is open.

- **R32** The kit is under the MIT licence: the six `LICENSE` files, the licence fields of every manifest, and every text that says "private" or "All rights reserved" about the kit.
- **R33** `THIRD_PARTY_NOTICES.md` also holds the notices of beui-native and of the files that Flutter's template brought.
- **R34** The repository has `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, forms for a fault and for a wish, and a template for pull requests. `SECURITY.md` points to GitHub's private vulnerability reporting and names no e-mail address.
- **R35** What tools and tests read below `docs/specs/2026-12-26-ui-kit-foundation/contracts/` and `mockups/` stands in `design/approved/`. No tracked file outside `docs/specs/` names a path below `docs/specs/`. The decision records stay, and name their spec by its id without a path.
- **R36** The public repository holds the history of `main` and the version tags, rewritten. Every author and committer address of the owner is his GitHub noreply address. No commit holds `docs/specs/`.
- **R37** The public repository is a new one called `alfin-efendy/pickman`. The present one is renamed to `alfin-efendy/pickman-archive` first, and stays private. It is set to read-only once the new one is public.
- **R38** The settings of the table "Once public" under Design are in place.

## Current state

- `check.yml` has one Linux job. It took 92 minutes for pull request 5, of which 87 were `bun run check` and 5 were setup. The run before it on `main` took 49 ([pickman-check.md](research/pickman-check.md)).
- `bun run check` starts one tool at a time. No log says how long a single check takes.
- 19 test files of `tools/` skip tests without Flutter, Dart, Cargo or rustfmt on the PATH. So a runner without them would be green and prove less.
- The checks for cases, coverage and sweeps read records that the test checks write below `build/`.
- `tools/repository/workflows.test.ts` describes the present workflow files exactly, and has to change with them. It refuses a job with permissions of its own, and an action outside `actions/`.
- The gates report this today ([baseline.md](research/baseline.md), measured on commit `759ecd41`):

  | Gate | Findings |
  |---|---|
  | jscpd 5.5.0 | 39 copies, 0.79% of the lines |
  | `bun lint` | no error, 27 warnings |
  | flutter_lints 6.0.0 | 32 |
  | knip 6.59.0, configured | 23 exports, 15 types, 4 dependencies and 1 file. The file, the dependencies and 8 exports are false alarms |
  | dart_code_linter 4.4.5 | 5 declarations and 2 files that only tests use |
  | cargo-shear 1.14.1 | 0 |
  | OSV-Scanner 2.8.1 | 8 in Svelte 5.46.4, 4 vulnerabilities in `zbus` and `zvariant`, 4 notices that a crate is unmaintained: `ttf-parser`, `zbus_names`, `zvariant` and `zvariant_derive` |
  | Gitleaks 8.30.1, whole history | 1 false alarm: the name of a key in `rust/gallery/tests/it/trials/steps.rs` |
  | zizmor 1.34.0 and actionlint 1.7.12 | 0 |
  | Semgrep 1.190.0 | 26 in TypeScript, 2 in Rust, 2 elsewhere. It has no rules for Dart or Svelte |

- On GitHub, every action may run and pinning is not required. Dependabot alerts are off. Rulesets answer 403 until the repository is public. There is no secret, webhook, deploy key or environment ([github-public.md](research/github-public.md)).
- All 998 commits carry one private e-mail address of the owner. Six `LICENSE` files say "This software is private". `docs/specs/` describes another private project ([exposure.md](research/exposure.md)).

## Constraints

- While private: $12 a month, which is about 2,000 Linux, 1,200 Windows or 193 macOS minutes from one pool. Each job is rounded up to a minute. No minutes are bought.
- Linux and Windows runners have 2 processors and 8 GB of memory while private, and 4 processors and 16 GB once public. At most 20 jobs run at once.
- Caches hold at most 10 GB.
- The Linux jobs run on `ubuntu-24.04`, where the accepted pictures were made.
- Bun stays the only JavaScript runtime. Each Linux job takes the Node of the image away before it runs a check.
- No version of a tool stands in a workflow file. `versions.json` holds them, with the SHA-256 of each download.
- The rules of Semgrep may not be passed on, so the repository holds none of them. The job loads `p/default`, `p/typescript` and `p/rust` when it runs, with `--metrics=off` and without the rule `detect-non-literal-regexp`.
- Allowed licences of crates: `MIT`, `Apache-2.0`, `Apache-2.0 WITH LLVM-exception`, `BSD-2-Clause`, `BSD-3-Clause`, `BSL-1.0`, `ISC`, `OFL-1.1`, `Ubuntu-font-1.0`, `Unicode-3.0`, `Unlicense`, `Zlib`, `0BSD`. A crate with a choice of licences passes when one choice is on the list. The four crates of the kit are left out of this check.
- Product code means every tracked source file except generated files, tests, `docs/` and `design/`. Generated files are those that `.gitattributes` marks. Galleries and `tools/` are product code.
- The noreply address is `9900492+alfin-efendy@users.noreply.github.com`.
- Tools that run only on Linux runners, with the SHA-256 of their release files:

  | Tool | Version | File | SHA-256 |
  |---|---|---|---|
  | OSV-Scanner | 2.8.1 | `osv-scanner_linux_amd64` | `57f5f728d1d2e5fe74c38e9e900d3ce707316b206360cfc3a798eb997d183b1f` |
  | cargo-deny | 0.22.3 | `cargo-deny-0.22.3-x86_64-unknown-linux-musl.tar.gz` | `f035cdae94653ba549241b4ef9e442b35649e9f7f5c1ee462381571763a9ff8c` |
  | Gitleaks | 8.30.1 | `gitleaks_8.30.1_linux_x64.tar.gz` | `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb` |
  | zizmor | 1.34.0 | `zizmor-x86_64-unknown-linux-gnu.tar.gz` | `00033f081cb32597a3b65c1eb127d463fa2ea3a568ff3f0c0a0b7eeb4c0fed50` |
  | actionlint | 1.7.12 | `actionlint_1.7.12_linux_amd64.tar.gz` | `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8` |
  | Semgrep | 1.190.0 | the image `semgrep/semgrep:1.190.0` | `7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402` |

- Tools that a person's machine needs too:

  | Tool | File | SHA-256 |
  |---|---|---|
  | jscpd 5.5.0 | `jscpd-linux-x64-gnu.tar.gz` | `3ba60fd25d4aef361fbce189d57f1f08cf072ea99e4643fb4e53f06c3f01e28a` |
  | | `jscpd-windows-x64-msvc.tar.gz` | `87e8a33b4a85d15e72996e7ed45c7828d48242579dd9168042d02ce814790dbb` |
  | | `jscpd-darwin-arm64.tar.gz` | `73cebcc317fcfad3735dd669f032da35b93a2b965bf6d6775592a39fde0d8753` |
  | cargo-shear 1.14.1 | `cargo-shear-x86_64-unknown-linux-gnu.tar.gz` | `282df08ba38e7fb2156d4e40bfd70bb9269c9c0563431d7865594ffcd422bb91` |
  | | `cargo-shear-x86_64-pc-windows-msvc.zip` | `439a3c203c177b06c538e13cfb7260972738b9e9e8dc6433d4ace416cf40eb36` |
  | | `cargo-shear-aarch64-apple-darwin.tar.gz` | `925a8e005a4966ce1e3f63d70743dbc68dd16e3369eea9aa91cfcb3ba61727cf` |

- knip 6.59.0 comes with `bun install`. flutter_lints 6.0.0 and dart_code_linter 4.4.5 are development dependencies of both Flutter packages, which reach no application.

## Approaches considered

1. **`bun run check` can be split, and the workflow only hands out the shares (chosen).** One entrance stays for people and for GitHub. A share that fails can be repeated anywhere. It costs the most work at the start, because the runner of the check and the test checks of three platforms change.
2. The workflow calls Playwright, Flutter and Cargo itself, with their own options for shares. Rejected: it is quicker to build, but the tests would then start in two ways that drift apart, against the rule of one entrance in `AGENTS.md`.
3. Only the four parts as four jobs, with the browsers apart. Rejected as the end state: the slowest part sets the time, and 10 minutes would need the work again. It is the first step on the way to the chosen approach.

## Design

No user interface, API contract or stored data is part of this work.

### The jobs of `ci.yml`

| Job | What it runs | Tools it installs |
|---|---|---|
| Plan | the decision of R8 | Bun |
| Static | the parts `design` and `quality`; of every platform the versions, formatting, types, layers and options, except `20-web-versions` and `42-rust-clippy` | Bun, Flutter, Rust, jscpd, cargo-shear |
| Tool tests | `20-web-versions`, which asks for every browser, and `23-web-tests` | Bun, Flutter, Rust, browsers, jscpd, cargo-shear |
| Browser, in shares | `24-web-browser` | Bun, browsers |
| Flutter, in shares | `33-flutter-tests` | Bun, Flutter |
| Rust, in shares | `42-rust-clippy` in the first share, `43-rust-tests` in all | Bun, Rust |
| Pictures | `26-web-pictures` and `35-flutter-pictures`, for the platforms that Plan selected | Bun, Flutter, browsers |
| Pictures of egui | `45-rust-pictures`, on Windows, for pull requests once public | Bun, Rust |
| Rest | checks that nobody assigned; only when there are any | all |
| CI Gate | the results of all jobs, then the join of R4 | Bun |

The first version has one share for every job except Browser, which has two. The printed seconds of R1 then decide. While private, the numbers of shares are the smallest that keep SC4 and R13. Once public, they are the smallest that keep SC5.

### The jobs of `security.yml`

| Job | What it runs | When |
|---|---|---|
| Plan | whether Dependencies and CodeQL run | always |
| Dependencies | OSV-Scanner and cargo-deny | R21 |
| Secrets | Gitleaks | always |
| Workflows | zizmor and actionlint | always |
| Semgrep | R25 | always |
| CodeQL | R26 | once public |
| Security Gate | the results of all jobs | always |

Each job of both workflows has a time limit: 45 minutes for a job that runs tests, 20 for every other.

### Modules and interfaces

- `tools/check/types.ts`: a check may say that it can be split, and whether it writes or reads records. A check that can be split is given its share.

  ```ts
  export const PARTS = ["design", "web", "flutter", "rust", "quality"] as const
  export type Share = { index: number; count: number }
  export type CheckInput = { root: string; versions: Versions; share?: Share }
  export type Check = {
    part: Part
    splits?: true
    records?: "writes" | "reads"
    run: (input: CheckInput) => CheckResult | Promise<CheckResult>
  }
  ```

- `tools/check/checks/50-…` to `59-…`: the checks of `quality`, one file for each gate, found by their folder like all others.
- `tools/ci/jobs.json`: the job of each check, and the number of shares while private and once public.
- `tools/ci/plan.ts` and `tools/ci/gate.ts`: the decisions of R8 and R9. They take their facts as arguments and print JSON, so that tests can call them.
- `tools/quality/install.ts`: installs jscpd and cargo-shear below `~/.local/share/pickman/`, one folder for each version, and on Windows below `%LOCALAPPDATA%\pickman\`. The checks look there, so the PATH need not change. When one is missing, the check fails and names this command.
- `tools/pictures/setup-linux.sh`: takes the names of the tools that a job needs. Without names it installs everything, as today.
- `versions.json`: a new group `tools`, with the version and the SHA-256 for each system. `readVersions` reads it.
- Configuration in the root: `.jscpd.json` with its baseline, `knip.ts` with its suppressions, `.gitleaks.toml`, `osv-scanner.toml`, `rust/deny.toml`, and `analysis_options.yaml` in both Flutter packages.
- `AGENTS.md` describes the new options, the part `quality`, the two gates and how a finding is accepted.

### Settings on GitHub

Now, in the private repository:

| Setting | Today | Wanted |
|---|---|---|
| Actions that may run | all | only those of GitHub |
| Pinning to a full SHA required | no | yes |
| Dependabot alerts and security updates | off | on |
| Delete a branch after its merge | no | yes |
| Ways to merge | merge, squash, rebase | merge commit only |
| Projects | on | off |
| Default token, and workflows approve pull requests | read, no | unchanged |

Once public, in the new repository, all of the above and:

| Setting | Wanted |
|---|---|
| Runs of pull requests from outside | wait for approval, for all external contributors |
| Secret scanning and push protection | on |
| Private vulnerability reporting | on |
| Ruleset for `main` | a pull request without a required review; "CI Gate" and "Security Gate" on an up-to-date branch; no force push; no deletion; the code scanning results of CodeQL, for errors and for security alerts that are high or higher. The role admin may pass it |
| Ruleset for the tags `v*` and `svelte-v*` | no change and no deletion, for everybody |
| Dependabot version updates | on, at most 5 open pull requests for each ecosystem |
| Issues | on |
| Description and topics | filled |

### The move, step by step

1. The owner checks that two-factor authentication is on for his account. He also switches on "Keep my email addresses private" and "Block command line pushes that expose my email".
2. One pull request in the present repository does R32 to R35.
3. In a fresh clone outside every checkout, `git-filter-repo` rewrites `main` and the tags (R36). No other branch is kept.
4. That clone is checked: Gitleaks over every commit, a search for the private address in every commit and file, and a complete `bun run check` on Linux. The owner reads the list of files in the history.
5. Every existing clone and worktree, on every machine, gets the address of `pickman-archive` or is deleted.
6. The present repository is renamed to `pickman-archive`. The new `pickman` is created as private with Actions off, and `main` and the tags are pushed to it.
7. The owner looks at it, and says yes. It becomes public, and the settings are made at once, before Actions is switched on.
8. A first pull request runs both gates. Then the two rulesets are made, because GitHub offers only checks that have run.

Steps 5 to 8 need the yes of the owner for each step.

## Behaviour, edge cases and errors

- The base of a pull request cannot be found, as in a shallow clone. Plan then selects everything.
- A share finds no test, because there are more shares than test files. It passes with a note. The join still needs every case.
- A record of a share cannot be downloaded. The join finds a case without a record, and "CI Gate" is red.
- A check is added and nobody assigns it. It runs in Rest (R10).
- A pull request comes from a fork. Nothing needs a secret or a repository variable, so the same jobs run.
- An advisory is published for a version that `main` holds. Open pull requests stay green unless they change a dependency. The next Saturday run is red, and GitHub tells the owner.
- A crate is only reported as unmaintained, as four are today. Each is accepted in `osv-scanner.toml` with the reason and a date.
- Two pull requests are green alone and break `main` together. While private, the next pull request shows it. Once public, the ruleset asks for an up-to-date branch.
- The month's minutes are used up. No run starts. While private the owner can still merge, and decides that himself. At one full run for each, about 10 merges fit into a month.
- A limit of R16 cannot be kept without harm. The function gets a comment with the reason, and the reviewer decides.
- A tool finds a use that it cannot see, such as a file that is found by its folder. The configuration names the folder as an entry, not each file.
- A test passes on a fast machine and fails on a runner. It is a fault of the test or the code, and is mended. A retry is not the answer.
- An old clone pushes to the address of the public repository. That would publish the old history. Step 5 of the move prevents it, and the blocked address is the second barrier.
- The release pushes a commit to `main` without a pull request. The ruleset lets the owner do it, and so lets him do any direct push. He uses it for releases only.
- A rewritten commit has another hash. Hashes in old texts point to `pickman-archive`.

## Testing decisions

- The seam for the check is `check()` in `tools/check/run.ts`, with copies of the repository that hold one fault, as its tests do today. New cases cover R2, R4, R5 and R6.
- For each of the four checks that can be split, a test lists the tests of all shares and compares them with the list without shares.
- The seam for CI is `plan.ts` and `gate.ts`, called with made-up facts. Each row of R8 and each case of R9 is a test.
- `workflows.test.ts` goes on reading the workflow files as data: triggers, time limits, pinned actions, no version, no secret. It allows one exception: the CodeQL job, with `security-events: write` and the actions of `github/codeql-action`.
- Each gate of `quality` has one test with a copy of the repository that holds one new finding.
- SC1 to SC3 are shown with real pull requests, which are closed without a merge.
- Nobody tests that GitHub starts the Saturday run. The first one is looked at.

## Rollout

1. The check prints times and can be split (R1 to R6, without `quality`).
2. `ci.yml` replaces `check.yml` with the first numbers of shares. The times of its runs set the final ones.
3. R29 and R30, then `security.yml` and Dependabot.
4. The part `quality`, one gate at a time, each with its recorded findings.
5. The settings "Now".
6. The move, after the last ticket of `ui-kit-foundation`.

To go back, restore `check.yml` from the history and disable the new workflow. The options of the check harm nothing when unused. The move can be undone until step 7. After that, anybody may have a copy.

This spec replaces three statements of `ui-kit-foundation`, whose approved text stays as it is:

- D61, that the repository stays private;
- the part of D72 that runs the whole check on `main`;
- 5.46.4 as the oldest Svelte.

## Decision log

| # | Decision | Options | Recommended | Decided by |
|---|---|---|---|---|
| D1 | The way to a public repository | new repository with a clean history; new repository with a rewritten history; open the present one | clean history | user: "nomor 2 tapi tidak di kerjakan sekarang nanti setelah semua ticket selesai", a rewritten history |
| D2 | Licence | MIT, Apache-2.0, all rights reserved | MIT | user |
| D3 | `docs/specs/` in public | take out and keep what tools read; clean and keep; keep | take out | user: "nomor 1 tapi kita kerjakan setelah semua pekerjaan selesai" |
| D4 | Scanners | OSV, cargo-deny, CodeQL and Semgrep; without Semgrep; OSV and Semgrep only | all four | user |
| D5 | Time for an answer | 30 minutes now and 10 once public; 10 now; four runners only | 30, then 10 | user |
| D6 | What a push to `main` repeats | light and egui on Windows; everything; everything weekly | light and egui | user |
| D7 | Findings that exist already | record and block new ones; clean first; only report | record | user |
| D8 | Where quality gates run | in `bun run check` and CI; only in CI | both | user |
| D9 | How the tests are split | approaches 1 to 3 | 1 | user |
| D10 | Oldest Svelte | 5.55.7, 5.46.4 | 5.55.7: OSV knows no vulnerability in it, and 8 in 5.46.4 | user |
| D11 | Semgrep, after it turned out to have no rules for Dart | use it and look again once CodeQL runs; leave it out | use it | user |
| D12 | The ruleset and the release | the admin may pass; release by pull request | the admin may pass | user |
| D13 | Contributions from outside | issues and pull requests; issues only | both | user |
| D14 | The specs leave the history too, not only the newest tree | whole history, newest tree | whole history: else D3 has no effect | agent's call, shown |
| D15 | The old repository is renamed and the new one takes its name | rename, a new name | rename: every address in the documentation stays | agent's call, shown |
| D16 | Plan reads whether the repository is private | that, a repository variable | that: GitHub hides variables from forks | agent's call, shown |
| D17 | A change to one platform runs that platform only | by platform, always everything | by platform, for the minutes | agent's call, shown |
| D18 | Rust counts cognitive complexity with the limit 15 | 15, 20, 25 | 15: the highest today is 15. Clippy calls its number an approximation, and no other tool reads Rust without Python | agent's call, shown |
| D19 | TypeScript and Dart count cyclomatic complexity with the limit 20 | 15, 20 | 20: fewer marks, and still a limit | agent's call, shown |
| D20 | `.svelte` files have no limit of complexity and no `bun lint` | none; lizard; ESLint | none: lizard needs Python, ESLint a second TypeScript. `svelte-check` still reads them | agent's call, shown |
| D21 | flutter_lints for Dart | flutter_lints, very_good_analysis | flutter_lints: 32 findings against 3,057 | agent's call, shown |
| D22 | `bun lint` without types | without, with | without: with types it reports 655, of which 602 are in tests | agent's call |
| D23 | A baseline of copies, not a share of the lines | baseline, at most 1% | baseline: a share lets new copies in | agent's call, shown |
| D24 | OSV reads advisories, and cargo-deny only licences, sources and yanked versions | both read advisories, one of them | one: a single list of accepted advisories | agent's call, shown |
| D25 | The dependency check runs for changed dependencies and on Saturday | always, that | that: else one new advisory blocks every open pull request | agent's call, shown |
| D26 | Weekly runs on Saturday | Saturday, Monday | Saturday, as the owner chose for Ryuzi | agent's call, shown |
| D27 | No automatic retry | retry, none | none, as the owner chose for Ryuzi | agent's call, shown |
| D28 | At most 130 Linux minutes for a full pull request | 130, no limit | 130, the estimate that D5 was chosen with | agent's call |
| D29 | Only merge commits | merge, squash, rebase | merge: all five pull requests were merged so | agent's call, shown |
| D30 | No code of conduct, no `CODEOWNERS`, no OpenSSF Scorecard | with, without | without: the first asks for a contact address, and there is one maintainer | agent's call |
| D31 | `docs/specs/` is ignored by git in the public repository | ignored, tracked | ignored, until the owner decides where later specs stand | agent's call |
| D32 | The moved contracts and mockups stand in `design/approved/` | there, `docs/` | there: formatting checks already leave `design/` alone | agent's call |
| D33 | The author names in the history stay | keep, replace | keep: only the address was named | agent's call |
| D34 | A new CodeQL finding blocks through the ruleset | ruleset, a step in the gate, report only | ruleset: GitHub compares with the base itself | agent's call |
| D35 | Clippy and `flutter analyze` keep their present checks | there, in `quality` | there: each tool runs once | agent's call |
| D36 | Dependabot updates versions only once the repository is public | once public, from now on | once public: the pull requests for Bun and for Actions run everything, which costs about $6.70 of the $12 a month | agent's call |
| D37 | Dependabot leaves out Svelte, Playwright and TypeScript | leave out, include | leave out: its pull request would always fail | agent's call |
| D38 | Semgrep only reports for `main` | report, fail | report: the pull request has blocked already | agent's call |
| D39 | `pictures-egui.yml` still runs the whole part `rust` for `main` | whole part, pictures only | whole part: no other run tests Rust on Windows, and the costs already include it | agent's call |

## Left to the builder

- How each test tool is told its share, as long as R3 holds. Rust may be split by crate.
- How caches are keyed, as long as only `main` writes what pull requests read.
- The names of jobs, except "CI Gate" and "Security Gate".
- The names and the order of the checks from `50` to `59`.
- The order in which the recorded findings are cleaned up later.

## Out of scope

- Publishing to a registry, a website, and GitHub Releases.
- A rule for test coverage in percent. The contracts already say which cases must pass.
- Windows and macOS runs of the web and Flutter tests.
- Where specs written after the move are kept.
- Cleaning up the recorded findings. Each ticket that touches such code may do it.

## Open questions

None.

## Links

- Research notes: [pickman-check.md](research/pickman-check.md), [baseline.md](research/baseline.md), [tools.md](research/tools.md), [github-public.md](research/github-public.md), [exposure.md](research/exposure.md), [ryuzi.md](research/ryuzi.md)
- The spec that this one changes in part: `docs/specs/2026-12-26-ui-kit-foundation/spec.md`
- Published copy: none
