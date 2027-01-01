# ryuzi: which CI/security gates, how laid out, at what minutes?

## Answer
- Two workflows, each ending in one check (`CI Gate`, `Security Gate`); a `classify` job picks jobs by changed paths (`ci.yml:48,420`; `security.yml:29,263`; `tools/ci/{classify,gate}.mjs`).
- Gates: rustfmt, docs, Clippy, jscpd, cargo-machete, tests, cargo-deny, Gitleaks, actionlint, zizmor, CodeQL. No Semgrep (D9), OSV (D8) or coverage (`docs/specs/2026-12-31-ci-security-pipeline/spec.md`).
- Tests: a 4-part Linux matrix (`ci.yml:295`); Windows/macOS by hand or variable.
- A warm-cache PR cost 38–40 billed Linux minutes; without cache 58 (`research/first-runs.md`).
- Private repo: rulesets and branch protection return 403, so gates only inform (`gh api .../rulesets`).

## Details for the spec
PR and main push run all rows unless noted; Security also Saturdays 01:30 UTC and by hand. B = fails the gate. Reads = TS/Svelte, Dart, Rust as configured.

| Gate, version | Config; threshold | B? / when | Reads |
|---|---|---|---|
| rustfmt, Clippy 1.101.0 | `rust-toolchain.toml`; `-D warnings`, Linux + Windows target | B | Rust |
| cognitive_complexity (Clippy) | `clippy.toml`; ≤25, product code only | B | Rust |
| jscpd 5.4.4 | `.jscpd.json`; ≤1%, 5 lines/70 tokens, tests excluded | B | Rust only (tool supports more, unverified) |
| cargo-machete 0.10.1 | manifest metadata; 0 unused deps | B | Rust |
| docs-check (own tool) | `Makefile:98` | B | docs |
| cargo-deny 0.22.3 | `deny.toml`; vulns, yanked, licences, sources; unmaintained/unsound warn | B; dependency files, schedule, manual | Rust |
| Gitleaks 8.30.1 | `.gitleaks.toml`; 0 findings, tree + PR commits | B | all |
| actionlint 1.7.12 (+shellcheck), zizmor 1.34.0 (auditor) | `actionlint.yaml`; 0 findings | B | workflows |
| CodeQL action v4.39.7, `rust, actions` | no build | advisory; public only, PR/schedule/manual | Rust; no TS/Dart |

- Unused code: only compiler/Clippy warnings; `pub` check rejected (D26).
- Tests: parts `cli-units`, `print`, `cli-root`, `rest` (catch-all), `fail-fast: false`, 16 threads (`linux-suite.mjs`). Push to main only compiles. No retries. Only `docs/specs/` changes skip code jobs. Concurrency cancels superseded PR runs.
- Caches: `actions/cache` restore everywhere, save only on main; key hashes toolchain, manifests, lock, `ci.yml`, `test.sh`; sources `touch`ed after restore (`ci.yml:13-20,137`). Each set 1,085 MiB.
- Pinning: actions by SHA with version comment; downloaded tools by version + SHA-256 (R16). `contents: read`, no secrets (R17). Dependabot Saturdays, grouped minor/patch, 3-day cooldown, cargo + actions.
- SARIF/reports: only CodeQL uploads; no artifacts; other tools log to console.
- Exceptions: `deny.toml` ignore needs id, reason, date (a comment convention; list empty). Gitleaks by value with description; zizmor/shellcheck inline with reason; `#[expect(..., reason)]` (38 marks); machete `ignored` with comment. No enforced expiry. See `CONTRIBUTING.md:60-133`.
- CI scripts and YAML are themselves tested (`tools/ci/test/`).
- Lessons: Gitleaks, cargo-deny, zizmor, machete can exit 0 after skipping work, so logs are grepped (`security.yml:80-99,125`). Gate needs `if: always()` (`ci.yml:423`). Splitting took CI from 35 min to under 10 (`spec.md:117`). Flaky tests were fixed afterwards (PR #241).

| Billed min (seconds rounded up per job) | CI | Security |
|---|---|---|
| PR, warm (238, spec) | 34 | 4 |
| PR, Cargo.lock changed (53085097782, 53085097694) | 53 | 5 |
| push main (53087220041, 53087220030) | 19 | 4 |

Warm PR per job: lint 3, Windows code 4, suite parts 5–7, others 1. CI wall: 446 s warm, 622 s cold.

Settings: private; `security_and_analysis` null; merge and squash allowed; branch not deleted on merge; all actions allowed, `sha_pinning_required` false; `gh variable list` printed nothing.

## Not found
Semgrep, OSV, coverage gate, SARIF beyond CodeQL, Windows/macOS minutes (searched workflows, spec folder, three runs). Not verified: CodeQL in practice (always skipped).

## Questions for the user
- Will pickman be public? This decides CodeQL, required checks and minute cost.
- Is ryuzi's 10-minute answer limit and 100-minute PR cap wanted for pickman too?
