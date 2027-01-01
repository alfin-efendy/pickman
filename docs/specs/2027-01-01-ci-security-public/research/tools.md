# tools: which current tools can gate quality and security for TS/Svelte, Dart and Rust?

## Answer
- TS 7 and Svelte are the main constraint. ESLint's TypeScript parser still needs TS 6 installed beside 7 ([typescript-eslint](https://typescript-eslint.io/users/dependency-versions/)). oxlint lints no Svelte templates ([oxc](https://oxc.rs/compatibility)); Biome's Svelte support is experimental ([Biome](https://biomejs.dev/introduction/language-support/)).
- The repo's Bun 1.5.0 has `bun lint`, which hands `.svelte` files to an installed `eslint` ([Bun](https://bun.com/docs/lint/plugins)).
- Duplication and cyclomatic complexity each have one tool reading all three languages: jscpd, lizard.
- Dart is weakest: Semgrep CE community-level only, CodeQL none, no pub licence data in [deps.dev](https://docs.deps.dev/faq/).
- The CodeQL licence allows CI only on OSI-licensed code or with a paid licence ([LICENSE](https://github.com/github/codeql-cli-binaries/blob/main/LICENSE.md)). This repo is "All rights reserved".
- GitHub reads no transitive `bun.lock` packages, so Dependabot alerts miss them ([2026-10-28](https://charpeni.com/blog/the-bun-dependabot-gap-dependabot-alerts-dont-see-bun-lock)); osv-scanner [reads it](https://google.github.io/osv-scanner/supported-languages-and-lockfiles/).

Dates are 2026. Y/P/N = yes/partly/no, in TS+Svelte / Dart / Rust order. "own" = own binary, no Node. † = from memory, unchecked.

| Tool (gate) | T/D/R | Licence; runtime | Version, date | Baseline / exception | Source |
|---|---|---|---|---|---|
| ESLint + eslint-plugin-svelte (lint, complexity) | Y/N/N | MIT; Node or `bun lint`, needs TS 6 | 10.17, 12-11; plugin 3.26.0, 12-31 | bulk suppressions | [docs](https://eslint.org/docs/latest/use/suppressions) |
| eslint-plugin-sonarjs (cognitive) | P/N/N | LGPL-3.0; TS <6.1 | 4.2.3, 11-25 | ESLint's | [npm](https://www.npmjs.com/package/eslint-plugin-sonarjs) |
| `bun lint` (lint, complexity) | P/N/N | Bun; no `typescript` needed | Bun 1.5, 12-18 | comments; `--suppress-all` in shell completions | [docs](https://bun.com/docs/lint) |
| oxlint | P/N/N | MIT; TS-7-ready | 1.100.0, 12-28 | `--suppress-all` | [PR](https://github.com/oxc-project/oxc/pull/19328) |
| Biome (lint, cognitive, max 15) | P/N/N | MIT†; own† | 2.6.12, 12-22 | `--suppress` comments | [rule](https://biomejs.dev/linter/rules/no-excessive-cognitive-complexity/) |
| clippy pedantic; `too_many_lines`, `excessive_nesting` | N/N/Y | in toolchain | Rust 1.101 | `#[allow]` only | [lints](https://clippy.rust-lang.org/stable/) |
| dart analyze + stricter set (very_good_analysis) | N/Y/N | in SDK | 11.1.0, 11-27 | `// ignore` | [pub](https://pub.dev/packages/very_good_analysis) |
| jscpd (duplication) | Y/Y/Y | MIT†; own | 5.5.0, 12-28 | `--baseline`, `--fail-on-new-clones` | [docs](https://jscpd.dev/guides/baseline) |
| lizard (cyclomatic) | Y/Y/Y | MIT; Python | 1.26.3, 12-31 | whitelist | [repo](https://github.com/terryyin/lizard) |
| DCM (complexity, unused) | N/Y/N | Free: 1 seat, 50k LOC; CI key Teams $80/month; OSS licence on request | 1.40.0, 10-15 | baseline Teams only | [pricing](https://dcm.dev/pricing/) |
| dart_code_linter (complexity, unused code/files) | N/Y/N | MIT | 4.4.5 | config excludes | [pub](https://pub.dev/packages/dart_code_linter) |
| knip (dead code, deps) | P/N/N | ISC†; Bun, no TS API; `.svelte` read by regex | 6.59.0, 12-27 | `--suppress-all` | [docs](https://knip.dev/features/bulk-suppressions) |
| dependency_validator (deps) | N/Y/N | Dart package | 5.1.1 | yaml ignore | [pub](https://pub.dev/packages/dependency_validator) |
| cargo-shear (deps, unlinked files) / machete (deps) | N/N/Y | MIT; own | 1.14.1, 11-13 / 0.10.1, 11-15 | config ignore† | [shear](https://crates.io/crates/cargo-shear) |
| osv-scanner (vulns, licences) | Y/P/Y (Dart: no licences) | Apache-2.0; own | 2.8.1, 12-22 | `osv-scanner.toml` | [releases](https://github.com/google/osv-scanner/releases) |
| cargo-deny (advisories, licences, sources) | N/N/Y | MIT/Apache; own† | 0.22.3, 12-03 | `deny.toml` ignore | [crate](https://crates.io/crates/cargo-deny) |
| Dependabot (updates; security) | P/Y/Y (bun: updates only) | free | hosted | config | [docs](https://github.com/github/docs/blob/main/data/reusables/dependabot/supported-package-managers.md) |
| Semgrep CE (SAST) | P/P/P, no Svelte listed | LGPL-2.1, rules own licence; Python | 1.190.0, 12-17 | `--baseline-commit` | [languages](https://docs.semgrep.dev/semgrep-ce-languages) |
| Opengrep (SAST fork) | P/P/P, no Svelte listed | LGPL†; own | 2.3.0, 12-31 | as Semgrep† | [repo](https://github.com/opengrep/opengrep) |
| CodeQL (SAST) | P (no `.svelte`)/N/Y | see Answer; private $30/committer/month | TS up to 7.0 listed | alert dismissal† | [languages](https://codeql.github.com/docs/codeql-overview/supported-languages-and-frameworks/) |
| GitHub secret scanning + push protection | all | free if public | hosted | bypass† | [docs](https://docs.github.com/en/code-security/getting-started/github-security-features) |
| gitleaks / betterleaks (secrets) | all | MIT; own | 8.30.1, 03-21 / 2.0.3, 12-16 | baseline file† | [gitleaks](https://github.com/gitleaks/gitleaks) |
| TruffleHog (secrets, verifies live) | all | AGPL-3.0; own† | 3.101.0, 12-22 | config† | [comparison](https://www.cybedefend.com/en/blog/open-source-secret-scanning-tools) |

| Workflow / supply chain | Licence, cost | Version, date | Source |
|---|---|---|---|
| zizmor (security audit; offline mode; ignores) | MIT; own | 1.34.0, 12-29 | [docs](https://docs.zizmor.sh/release-notes/) |
| actionlint (correctness) | MIT; own | 1.7.12, 03-30 | [releases](https://github.com/rhysd/actionlint/releases) |
| poutine (pipeline security) | Apache-2.0; own | 1.1.7, 12-14 | [releases](https://github.com/boostsecurityio/poutine/releases) |
| OpenSSF Scorecard (posture score) | Apache-2.0 | action 2.6.0, 11-19 | [releases](https://github.com/ossf/scorecard-action/releases) |
| harden-runner (runtime egress) | free tier: public repos | 2.24.0, 12-02 | [comparison](https://anonhaven.com/en/zizmor-poutine-actionlint-github-actions-scanners-compared/) |
| dependency-review-action | free if public; relies on dependency graph (no `bun.lock`) | not checked | [docs](https://docs.github.com/en/code-security/concepts/supply-chain-security/supply-chain-security) |
| syft (SBOM); attest-build-provenance | Apache-2.0; attestations free if public | 1.58.0, 12-16; 4.2.2 | [attest](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) |

Ruled out: rust-code-analysis (last release [2023-01](https://crates.io/crates/rust-code-analysis)); cargo-udeps (needs nightly); cargo-audit (advisories only, inside cargo-deny's scope); clippy `cognitive_complexity` (Clippy says it does not measure that); Trivy (no [Dart licences](https://trivy.dev/docs/latest/coverage/language/dart/); releases [compromised March 2026](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)).

## Details for the spec
- No `analysis_options.yaml` is tracked, although the brief named two: Dart has no chosen lint set.
- `tools/check/checks/42-rust-clippy.ts:43` sets `build.warnings="deny"`. Rust 1.100+ has [`cargo::unused_dependencies`](https://doc.rust-lang.org/stable/cargo/reference/lints.html) on by default (not dev-dependencies), so this is likely gated already.
- `rust/Cargo.toml` denies only `unwrap_used`, `expect_used`; forbids `unsafe_code`.
- About half the sources are generated or fixtures, so every duplication, complexity and dead-code gate needs exclusions.
- Gitleaks calls itself feature-complete, security patches only (project's own statement).
- Common practice: SHA-pinned actions (already done). Complexity thresholds and cognitive metrics are each vendor's choice.

## Not found
- Not tried: any tool on this repo, so TS 7, Bun-only operation, Svelte 5 parsing and noise levels are unproven.
- Whether `bun lint`'s handoff to ESLint needs Node ([docs](https://bun.com/docs/lint/plugins) are silent).
- A cognitive-complexity rule built into `bun lint` (none seen on its rules page).
- A licence gate for pub packages (checked osv-scanner, deps.dev, Trivy; not pana).
- Duplication or complexity specifically over Svelte markup: depth untested.
- CodeQL terms for a public, non-OSI repo using GitHub's default setup (read the CLI licence only).

## Questions for the user
1. Will the public repo get an OSI licence or stay "All rights reserved"? It decides CodeQL, and likely DCM's open-source licence.
2. May CI add TS 6 beside TS 7, npm dev packages, and a Python tool (lizard, Semgrep), given Bun-only?
3. Is paying for DCM acceptable?
4. Gate only new findings (baselines), or clean up existing ones first?
