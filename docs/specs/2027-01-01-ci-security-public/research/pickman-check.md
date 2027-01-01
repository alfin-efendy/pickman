# pickman-check: how is `bun run check` built, where does CI time go, where can it split?

## Answer
- The ready seam is the four parts: `bun run check design|web|flutter|rust` (tools/check/run.ts:87). No argument selects one check or a shard.
- The parts are not really parallel today: run.ts:102 uses `Promise.all`, but tools start with `spawnSync` (tools/check/tool.ts), so only the async picture drawing overlaps.
- Per-check and per-part minutes are **not in the logs**: parts interleave and each prints once, at its end.
- Splitting by part has one trap: `web` runs `bun test tools web` (checks/23-web-tests.ts:44), and its tool tests need cargo, rustfmt, flutter and dart. Without one they are skipped, not failed (tools/check/needs.ts:9-11).
- tools/repository/workflows.test.ts pins the single-job layout.

## Time (minutes)
| Step | 53070114205 | 52637891781 |
|---|---|---|
| Disk cleanup | 2.9 | 1.0 |
| setup-linux.sh (Bun, Flutter, browsers, libraries) | 2.2 | 2.0 |
| Rust toolchain | 0.1 | 0.2 |
| `bun run check` | 86.9 | 45.4 |
| Job | 92.2 | 48.6 |

Inside the 86.9 min: the `rust` block printed at +83.8, design +83.9, flutter +86.0, web +86.9. Inference: the last ~3 min is mostly picture drawing. `check rust` alone on Windows (53082072824, with egui pictures) took 23.4 min.

## Details for the spec
Needs per part (all need Bun, `bun install`, git):
- design: nothing else.
- web: Playwright and three browsers; also Rust and Flutter, for 23. 29-web-cases and 29-web-coverage read `build/cases/web`, written by 24 (which deletes it first).
- flutter: Flutter. 38 and 39 read `build/cases/flutter` from 33.
- rust: Rust. 48, 49-coverage and 49-sweeps read `build/cases/egui` and `build/sweeps/egui` from 43. 42 and 43 share `rust/target`. egui pictures are skipped on Linux.
- No part reads another part's `build/` output. No `.svelte-kit` found.

Sharding:
- Playwright: 24 passes only `--add-reporter=json` (24:148), so `--shard` needs new plumbing. cases.spec.ts writes one record per contract test, and 29 requires all: records must be merged, or 29 run after the merge.
- Flutter: record.dart writes one file per component holding only the cases that ran. Shards need a per-case union before 38/39.
- Rust: 43 parses `cargo test` output, and 48/49 need all records and sweeps. nextest is not in versions.json.
- Bun: local 1.4.3 `bun test --help` lists `--shard=M/N` (by file) and `--timings`. 23 passes neither.

workflows.test.ts would break on (lines):
- 51, 59: exact three workflow files and triggers.
- 132: check.yml asks `jq -r .rust` exactly once.
- 148-163: a line exactly `bun run check`, after frozen install and `unset GITHUB_ACTIONS`.
- 171-178: upload step after check, path `build/pictures/`.
- 188-190: `df -h` before check and last.
- 202: job named `check` with exactly the two CARGO env values.
- 212: `setup-linux.sh --with-libraries` exactly once.
- 82: timeout per job ≤ a sixth of monthly allowance (Linux 333).
- 137: only `actions/*`, pinned.

Setup and disk:
- No Actions cache exists (`actions/cache/usage`: 0).
- Disk used/72G: 60 at start, 34 after cleanup, 39 after setup, 43 after check (30 free).
- setup-linux.sh always installs Bun, Flutter and browsers; no per-part option.
- Branch protection and rulesets: 403 (private, free plan).

## Not found
- Minutes per check or per part on Linux (both logs, failed run 52997671199): not recorded.
- Cacheable sizes (Flutter, browsers, cargo): not printed.
- `flutter test --total-shards` and Playwright shard behaviour: not tried.
- Whether each part passes alone on a fresh runner: not tried.

## Questions for the user
- Parallel jobs repeat 3-6 min of setup each, billed while private. Is that acceptable within the $12 allowance, or does the repository go public first?
