# baseline: what the gates report today

## Answer

Commit 759ecd41, macOS arm64. Duplication and complexity: product code (no generated, tests, `docs/`, `design/`; galleries and `tools/` in).

| Gate | Tool and version | Language | Findings | At which limit | Seconds |
|---|---|---|---|---|---|
| duplication | jscpd 5.5.0 | TS | 10 clones, 0.57% lines | 5 lines, 70 tokens | 0.02 |
| | | Svelte | 7 clones, 0.77% | same | 0.01 |
| | | Dart | 7 clones, 0.63% | same | 0.01 |
| | | Rust | 15 clones, 1.19% | same | 0.02 |
| | | all four | 39 clones, 0.79% | same | 0.02 |
| complexity | clippy 0.1.101 cognitive | Rust | 0 / 0 / 0 | 15 / 20 / 25 | 15 cold, 0.7 warm |
| | clippy too_many_lines | Rust | 10 | 100 (default) | same run |
| | lizard 1.26.3 cyclomatic | TS | 16 / 9 | >15 / >20 | 0.5 |
| | | Svelte | 8 / 2 | same | 0.2 |
| | | Dart | 12 / 3 | same | 0.2 |
| | | Rust | 13 / 8 | same | 0.3 |
| | dart_code_linter 4.4.5 | Dart, two `lib/` | 2 / 0 | >15 / >20 | 11 |
| | `bun lint` 1.5.0 complexity | TS | 11 | 20 | 0.02 |
| lint | `bun lint` 1.5.0 | TS | 0 errors, 27 warnings | defaults | 0.02 |
| | same, `--type-aware` | TS | 33 errors, 622 warnings | defaults | 0.1 |
| | flutter analyze 3.50.4 | Dart | 0 | as today (no options file) | 7.7 |
| | + flutter_lints 6.0.0 | Dart | 32 | package set | 5.7 |
| | + very_good_analysis 11.1.0 | Dart | 3057 | package set | 3.7 |
| dead code | knip 6.59.0 | TS/Svelte | files 51, dev deps 4, exports 148, types 39 | no config | 1.6 |
| | same, configured | TS/Svelte | files 1, dev deps 4, exports 23, types 15 | `knip.ts` | 0.7 |
| | dart_code_linter | Dart | unused code 5, files 2 | defaults | 11 |
| | cargo-shear 1.14.1 | Rust | 0 deps; 1 warning (4 empty files) | defaults | 0.2 |
| | cargo-machete 0.10.1 | Rust | 0 | defaults | 0.3 |
| vulnerabilities | osv-scanner 2.8.1 | 3 lock files | 16 (npm 8, crates 8, Pub 0); 12 fixable | all | 17 first, 3.5 |
| | cargo-deny 0.22.3 | Rust | 4 vulnerabilities, 22 duplicate warnings; bans and sources ok | defaults | 3, then 1.6 |
| licences | cargo-deny list | Rust | 403 entries | none set | 0.4 |
| secrets | gitleaks 8.30.1 | all refs | 1 | defaults, redacted | 1.0 |
| workflows | zizmor 1.34.0 offline | YAML | 0 (3 suppressed); pedantic 3 info | regular | 0.01 |
| | actionlint 1.7.12 | YAML | 0 | defaults | 0.1 |
| SAST | semgrep 1.190.0 | TS | 26 (22 WARNING, 4 INFO) | 3 packs | 13 (all) |
| | | Rust | 2 INFO | | |
| | | TOML / Python | 1 MEDIUM / 1 WARNING | | |
| | | Dart, Svelte | 0: no rules | | |

## Details for the spec

Duplication
- jscpd reads `.svelte` (as script, markup, CSS), `.dart`, `.rs`. No clones across `web`, `flutter`, `rust`.
- Largest (tokens): `tools/check/checks/38-flutter-cases.ts` ~ `48-rust-cases.ts`; `tools/generate/look/egui/motion.ts` ~ `flutter/motion.ts`; `rust/crates/egui/src/components/input.rs` ~ `textarea.rs`.

Complexity
- Rust cognitive maximum: 15; 5 functions above 10.
- too_many_lines largest, in `rust/crates/egui/src/components/`: `input_group.rs:127` 235, `toggle_group.rs:91` 213, `tabs.rs:122` 181.
- Highest lizard: `tools/check/rust-modules.ts:63` 51; `flutter/pickman/lib/src/behavior/placement.dart:59` 38; `rust/crates/egui/src/shared/panel.rs:211` 36; `web/svelte/src/shared/pill.svelte` 27. TS above 15: `tools/` 15, `web/` 1.
- lizard reads `.svelte`.
- Limits do not transfer between Dart tools: `placePanel` is 38 in lizard, 14 in dart_code_linter.
- `bun lint` has `complexity`; highest test code: `web/gallery/tests/sweeps/texts.ts:254` 41.

Lint
- `bun lint` works beside TypeScript 7, type-aware too; `.svelte` is ignored (no ESLint installed). 434 files, tests included.
- Default rules: no-regex-spaces 9, no-explicit-any 7, preserve-caught-error 5, no-disabled-tests 2, four others 1 each.
- Type-aware noise: 602 of 655 in tests. Top: no-unsafe-member-access 292, -assignment 82, -return 63, -call 48, no-unnecessary-type-assertion 44, no-unsafe-argument 32, no-base-to-string 22, restrict-template-expressions 18, unbound-method 12, no-regex-spaces 9.
- flutter_lints: curly_braces_in_flow_control_structures 15, library_private_types_in_public_api 6, implementation_imports 6, prefer_initializing_formals 2, three others 1.
- very_good_analysis: lines_longer_than_80_chars 1347, public_member_api_docs 606, always_use_package_imports 414, unnecessary_type_name_in_constructor 310, specify_nonobvious_property_types 98, always_put_required_named_parameters_first 56, prefer_const_constructors 33, type_annotate_public_apis 22, curly braces 15, prefer_int_literals 14.

Dead code
- knip unconfigured: all 51 files are false alarms (found by folder or script, or generated). It needs entries and a Svelte compiler.
- Configured, false: the file, all 4 dev dependencies, 8 of 23 exports (Svelte instance exports). The 15 types are unchecked.
- Dart: none is public API. The 5 symbols and 2 files (`behavior/letters.dart`, `results.dart`) are used by tests only.
- cargo-shear's empty files: `rust/crates/behavior/src/{filter,hover,toast_queue,type_ahead}.rs`.

Security
- npm: all 8 are `svelte` 5.46.4, the deliberate `svelte-oldest` (fixed by 5.55.7).
- crates: zbus 3, zvariant 2, zbus_names, zvariant_derive, ttf-parser 1 each. cargo-deny reports only RUSTSEC-2026-0724, -0740, -0741, -0752.
- gitleaks: `generic-api-key`, `rust/gallery/tests/it/trials/steps.rs`, commit 02255fc4.
- Licences: MIT 357, Apache-2.0 292, Unicode-3.0 20, Zlib 20, others under 10 each. GPL and LGPL appear only as OR alternatives.
- semgrep: detect-non-literal-regexp 18 (noise candidate), replaceall-sanitization 4, prototype-pollution-loop 2, Rust `args` 2, four others 1. 14 of 30 in tests; default ignores skipped 407 files.

## Commands

Run in a clone (`repo/`), from `measure/` unless a folder is named; scripts and configs are in `measure/config/`. `product/` is made by `python3 config/product.py repo product`. Caches were below `measure/`.

```sh
# product/
jscpd --no-gitignore -l 5 -k 70 -f typescript|svelte|dart|rust|typescript,svelte,dart,rust -r json,console .
python3 ../config/lizard.py   # uvx lizard==1.26.3 --csv -l typescript|dart|rust (none for .svelte)
# repo/rust: clippy.toml = original + "cognitive-complexity-threshold = 15|20|25"
cargo +1.101.0 clippy --workspace --locked --message-format json -- -W clippy::cognitive_complexity -W clippy::too_many_lines
cargo-shear; cargo-machete; cargo-machete --with-metadata
# repo/
bun install --frozen-lockfile
bun lint --no-script -f json $(python3 ../config/ts-files.py .)          # also with --type-aware
bun lint --no-script --rule 'complexity: [error, 20]' -f json <same files>
bun lint --explain complexity
bunx knip@6 --no-progress                                                # then with config/knip.ts copied in
osv-scanner scan source --offline-vulnerabilities --download-offline-databases --local-db-path ../cache/osvdb --lockfile bun.lock --lockfile rust/Cargo.lock --lockfile flutter/gallery/pubspec.lock
cargo-deny --manifest-path rust/Cargo.toml --locked --config ../config/deny.toml check advisories bans sources
cargo-deny --manifest-path rust/Cargo.toml --locked --config ../config/deny.toml list   # -l license; -f json -l crate
git fetch <original> '+refs/remotes/origin/*:refs/remotes/upstream/*'
gitleaks git --redact --log-opts=--all --report-format json --report-path <file> .
zizmor --offline --persona=regular|pedantic .github/workflows
actionlint -no-color                                                     # used the installed shellcheck
uvx semgrep@1.190.0 scan --metrics=off --disable-version-check --config p/default --config p/typescript --config p/rust --json .
# repo/flutter/{pickman,gallery}
flutter pub get; dart pub add dev:dart_code_linter:4.4.5
EX='{**/*.g.dart,**/behavior/letters_table.dart,**/behavior/words.dart,**/tokens/icons.dart,**/tokens/tokens.dart}'
dart run dart_code_linter:metrics analyze lib --reporter=json --json-path=<file> --exclude="$EX"
dart run dart_code_linter:metrics check-unused-code lib --reporter=json --exclude="$EX"   # and check-unused-files
flutter pub add dev:flutter_lints dev:very_good_analysis:11.1.0
flutter analyze --no-pub   # without analysis_options.yaml, then with config/analysis_options.<set>.yaml
```

## Not measured

- Semgrep for Dart: `p/dart`, `p/flutter` answer 404; `r/dart` is empty.
- Lint and SAST of Svelte markup; npm and pub licences.
- Linux and Windows. Times exclude installs.
- Inline Rust test modules (14 files) stay in jscpd and lizard counts.
- zizmor and cargo-shear publish no checksum file (GitHub asset digest compared); the other binaries match.
