---
id: ci-security-public/00
type: epic
title: "CI in parallel, with quality and security gates"
status: in-progress
approved: "2027-01-01 by alfin-efendy"
approved_digest: "sha256:a2da741737816a74edc70ca9b9d73e4ea2481481fe2a50d864fa156005551cab"
spec: docs/specs/2027-01-01-ci-security-public/spec.md
spec_digest: "sha256:ad0ea1dac03670e2a5fb759ed11a370db8f6a427a038908b94ea125241bf76a6"
method: flow
tracker: local
tracker_container: ""
tracker_key: ""
tracker_url: ""
---

# 00: CI in parallel, with quality and security gates

## Outcome

A pull request gets two answers, "CI Gate" and "Security Gate", within 30 minutes while the repository is private. What fails in "CI Gate" can be repeated with one `bun run check` command on a person's machine. Copies of code, complex functions, lint and unused code fail the check, and vulnerable dependencies, secrets and unsafe code fail the security workflow.

## Why

A pull request waits 92 minutes today for one job, and nothing looks for the faults that the new gates find. Spec: `docs/specs/2027-01-01-ci-security-public/spec.md`, and the decisions 0003 and 0004 in `docs/adr/`.

## Success criteria

- SC1: three faults turn "CI Gate" red, and a pull request without a fault turns it green. Proved by 20.
- SC2: a made-up secret turns "Security Gate" red, and the log does not show the value. Proved by 20.
- SC3: a dependency version with a published vulnerability turns "Security Gate" red. Proved by 20.
- SC4: three runs in a row answer at most 30 minutes after their start. Proved by 20.

## Binding constraints

- While private: $12 a month, which is about 2,000 Linux, 1,200 Windows or 193 macOS minutes from one pool. Each job is rounded up to a minute. No minutes are bought.
- Linux and Windows runners have 2 processors and 8 GB of memory while private, and 4 processors and 16 GB once public. At most 20 jobs run at once.
- Caches hold at most 10 GB.
- The Linux jobs run on `ubuntu-24.04`, where the accepted pictures were made.
- Bun stays the only JavaScript runtime. Each Linux job takes the Node of the image away before it runs a check.
- No version of a tool stands in a workflow file. `versions.json` holds them, with the SHA-256 of each tool below. Bun and Flutter are compared with the lists that their makers publish, as today.
- The rules of Semgrep may not be passed on, so the repository holds none of them. The job loads `p/default`, `p/typescript` and `p/rust` when it runs, with `--metrics=off` and without the rule `detect-non-literal-regexp`.
- Allowed licences of crates: `MIT`, `Apache-2.0`, `Apache-2.0 WITH LLVM-exception`, `BSD-2-Clause`, `BSD-3-Clause`, `BSL-1.0`, `ISC`, `OFL-1.1`, `Ubuntu-font-1.0`, `Unicode-3.0`, `Unlicense`, `Zlib`, `0BSD`. A crate with a choice of licences passes when one choice is on the list. The four crates of the kit are left out of this check.
- Product code means every tracked source file except generated files, tests, `docs/` and `design/`. Generated files are those that `.gitattributes` marks. Galleries and `tools/` are product code.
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

## Plan

| Wave | Ticket | Type | Blocked by | Size | Risk | Gate |
|---|---|---|---|---|---|---|
| 1 | 01 One check runs alone, and every check says its seconds | story | none | S | low | review |
| 1 | 06 A job installs only the tools it names | task | none | M | medium | review |
| 1 | 09 The lock files hold no known vulnerability | task | none | S | medium | review |
| 1 | 13 Dependabot opens pull requests for vulnerabilities only | task | none | XS | low | review |
| 2 | 02 The browser tests run in shares, and a join proves every case | story | 01 | M | medium | review |
| 2 | 14 A new copy of code fails the check | story | 01, 06 | M | medium | review |
| 3 | 03 The tool tests run in shares, and no missing tool goes unseen | story | 02 | S | low | review |
| 3 | 04 The Flutter tests run in shares | story | 02 | S | medium | review |
| 3 | 05 The Rust tests run in shares | story | 02 | S | medium | review |
| 3 | 07 Plan and gate decide from facts | task | 02 | M | medium | review |
| 3 | 15 Lint and complexity hold for TypeScript | story | 14 | S | low | review |
| 3 | 16 Lint, complexity and unused code hold for Dart | story | 14 | M | medium | review |
| 3 | 17 Unused TypeScript and Svelte code fails the check | story | 09, 14 | M | medium | review |
| 3 | 18 Complexity and unused crates hold for Rust | story | 14 | S | low | review |
| 4 | 08 ci.yml answers each pull request with one gate | story | 03, 06, 07 | M | medium | review |
| 5 | 10 A vulnerable dependency turns Security Gate red | story | 06, 07, 08, 09 | M | high | review |
| 6 | 11 Secrets and unsafe workflows turn Security Gate red | story | 10 | S | high | review |
| 7 | 12 Semgrep reads the code now, and CodeQL once it is public | story | 11 | M | medium | review |
| 8 | 19 The settings on GitHub fit the gates | task | 12, 13 | XS | medium | apply |
| 8 | 20 The gates hold on GitHub within 30 minutes | task | 04, 05, 12, 15, 16, 17, 18 | M | medium | apply |

8 waves; at most 8 tickets to build at the same time.

## Coverage

| Spec item | Covered by |
|---|---|
| R1 | 01 |
| R2 | 01, 02 |
| R3 | 02, 03, 04, 05 |
| R4 | 02, 04, 05 |
| R5 | 01, 14 |
| R6 | 03, 08 |
| R7 | 08 |
| R8 | 07 |
| R9 | 07 |
| R10 | 07 |
| R11 | 07, 08 |
| R12 | 07, 08 |
| R13 | 20 |
| R14 | 08 |
| R15 | 14 |
| R16 | 15, 16, 18 |
| R17 | 15, 16 |
| R18 | 16, 17, 18 |
| R19 | 14, 15, 16, 17 |
| R20 | 10 |
| R21 | 10 |
| R22 | 10 |
| R23 | 11 |
| R24 | 11 |
| R25 | 12 |
| R26 | 12 |
| R27 | 13 |
| R28 | 06, 10 |
| R29 | 09 |
| R30 | 09 |
| R31 | 19 |
| SC1 | 20 |
| SC2 | 20 |
| SC3 | 20 |
| SC4 | 20 |

## Risks and gates

Gates:

- **Before the first push** (08): the user allows the push of the branch and the draft pull request. Every push after that uses up to 130 minutes of the month.
- **Steps for the user** (`apply`): 19, where he says yes to each setting on GitHub. 20, where he says yes to the trial pull requests and merges the small one with the numbers of shares.

Alone in the main checkout, after the pull request of this epic is merged: 19 and 20. Dependabot, a run by hand and the caches all need the files on `main`.

On the user's machine: 06 installs jscpd and cargo-shear in the folder of the other tools. The set-up of Linux is tested in a container or on GitHub, because this Mac has another processor.

The longest chain goes through 01, 02, 07, 08, 10, 11, 12 and 20, so these go first.

Where a mistake would cost most:

- 02 and 07: a join or a gate that lets a fault pass makes every later green worthless. Each is tested with one fault of every kind.
- 10 and 11: a scanner that reads nothing looks like one that finds nothing. Each job fails when its tool does not name what it was given.
- 20: its runs use about 670 minutes, which is about $4 of the $12 of a month.

Files that several tickets change:

- `AGENTS.md`: each ticket writes in the section it names, and 15 to 18 add one paragraph each. Whoever is merged later keeps both.
- `versions.json`: 06 adds a group and 09 changes one line elsewhere, so neither waits for the other.
- The gates of 14, 15 and 17 read every file of `tools/`. Whoever is merged after one of them runs `bun run check quality` on the merged state, and mends what it finds in new code.
- `workflows.test.ts`, `security.yml` and `tools/ci/plan.ts`: 08, 10, 11 and 12 change them one after the other.

Agent's calls, for the user to judge:

- The browser tests are the first ones in shares, and bring the join with them (02). The other three test checks follow the same way and can be built at the same time (03 to 05).
- `ci.yml` starts with few shares, and 20 sets the final numbers from measured times.
- The gates of `security.yml` come one after the other, because they change the same file.
- The first gate of the part `quality` is the one for copies (14), because it works alike for every language and sets the pattern for the other four.
- Today's findings are mended, or marked with a reason, in the ticket that brings their gate. Copies and unused exports are recorded in a baseline instead, as the spec says.
- 09 mends the lock files before the scanner comes, so that "Security Gate" starts green.
- 19 and 20 are not part of the pull request of this epic, because they need the merged `main`.
- The ticket 95 of `ui-kit-foundation` names the workflow `check`, which no longer exists after 08. A run of `ci.yml` by hand on `main` takes its place.

## Out of scope

- Publishing to a registry, a website, and GitHub Releases.
- A rule for test coverage in percent. The contracts already say which cases must pass.
- Windows and macOS runs of the web and Flutter tests.
- The move to a public repository, which is the spec `public-repository`.
- Cleaning up the recorded findings. Each ticket that touches such code may do it.
