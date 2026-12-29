# design-md-format: What can Google's DESIGN.md format express today, and which tokens of this kit would have no place in it?

## Answer

- **Fits:** colours with OKLCH and alpha, type, radii, spacing, control heights, and tweens with `ms` durations and cubic-bezier curves (`docs/spec.md:83-143`).
- **No defined place:** springs, shadows, opacity, blur, breakpoint widths, focus rings, reduced motion, platform differences. Custom keys can hold them, but Google's tools neither validate nor export those (`rules/unknown-key.ts:23-58`, `rules/token-like-ignored.ts:74-99`).
- **Light and dark** are group names that "carry no behavior" (`docs/spec.md:156`). Theme support is an open pull request (#128).
- **Exports** (source read, not run) are web-only and lossy: all flatten colours to 8-bit sRGB, only Tailwind 3 gets motion, none gets components (`commands/export.ts:20`). A JavaScript API can feed other exporters (`linter/lint.ts:37-63`); nothing official exists for Dart or Rust.
- **Role unsettled:** the spec calls tokens "the normative values" (`docs/spec.md:8`), `PHILOSOPHY.md:42` calls them "context" (#194, open). The format is `alpha` (`README.md:389`). Prose can point to a token file as `@tokens.json` (`docs/spec.md:160-170`).

## Details for the spec

Clone: `research\src\design-md` at `326ec86` (0.5.0, 2026-12-09), still the head of `main` on 2026-12-26. `docs/`, `examples/`, `README.md` and `PHILOSOPHY.md` are at its root; `commands/` and `linter/` are in `packages/cli/src/`; `rules/` is `linter/linter/rules/`; `model/`, `parser/`, `dtcg/`, `css-vars/` and `tailwind/` are in `linter/`. `#N` means https://github.com/google-labs-code/design.md/issues/N, read 2026-12-26. Tool behaviour comes from reading the source, not from running it.

### Tokens the kit needs

| Token kind | Can DESIGN.md hold it? | How it is written | What the linter and the exporters do with it | Evidence |
|---|---|---|---|---|
| Opaque colours | yes | `colors.accent: "oklch(72% 0.18 195)"`; also hex, named, `rgb`, `hsl`, `hwb`, `lab`, `lch`, `oklab`, `color-mix(in srgb, …)` | Invalid value: error. Kept only as 8-bit sRGB with clipped channels, so `accent`, `success` and `warning` lose their wide-gamut part in every export, although the spec says the original format is preserved | `docs/spec.md:113-123`; `model/spec.ts:36-46`; `model/color-parser.ts:181-193,583-587`; out-of-sRGB tokens: `beui-style.md`, lines 30-34 |
| Translucent colours | yes | `"rgb(28 28 28 / 0.55)"`, `"oklch(15% 0 0 / 0.06)"`, `"#0b0b0b0f"` | The contrast rule ignores alpha (#195, open). DTCG writes `alpha` to three decimals; the others write `#rrggbbaa`, so 6% becomes 15/255 = 5.9% | `model/color-parser.ts:286-301`; `rules/contrast-ratio.ts:25-45`; `dtcg/handler.ts:87-101` |
| Light and dark values | yes, as names only | `colors.light.background` and `colors.dark.background`, or `colors.background: { light: …, dark: … }` | Exported side by side, for example `--color-light-background` and `--color-dark-background` in one `:root`; no export writes a media query or theme selector. Once any component exists, a mode colour that no component uses gets an `orphaned-tokens` warning | `docs/spec.md:156,261-280`; `model/handler.test.ts:79-94`; `css-vars/serialize.ts:25-36`; `rules/orphaned-tokens.ts:60-99` |
| One component colour that follows the theme | no | `{colors.background}` needs a token of exactly that name, so components are written twice: `card-light`, `card-dark` | A reference to a group is a `broken-ref` error | `model/handler.ts:199-207,520-540`; `linter/index.test.ts:296-308` |
| Radii | yes | `rounded.panel: 16px`, or a reference such as `{rounded.lg}` | px, em and rem only; another unit is an error, and a bare number is dropped silently. In all exports | `docs/spec.md:135,442-455`; `model/handler.ts:100-130` |
| Concentric radius rule | no | Prose under Shapes | A value is one dimension or one whole reference, so `calc({rounded.lg} - 8px)` is an error | `model/handler.ts:106-127`; `model/spec.ts:215-217` |
| Control sizes | yes, partly | `components.button-md: { height: 40px, padding: 0 20px }`, or named `spacing` entries | `components` knows `height`, `width`, `size` and `padding`; padding is one value, and `0 20px` is kept as unchecked text (#160, open). Gap and icon size: warning. Components are never exported, `spacing` is | `docs/spec.md:553-564`; `model/handler.ts:191-215`; `examples/atmospheric-glass/DESIGN.md:115` |
| Type scale, tracking, tabular figures | yes | `typography.body: { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, fontFeature }` | Other properties: warning, dropped. `css-vars` has no typography, and no export carries `fontFeature`. DTCG turns line height into a multiplier and keeps `em` tracking, a unit DTCG does not allow | `docs/spec.md:125-133`; `model/handler.ts:364-467`; `dtcg/handler.ts:118-186`; https://www.designtokens.org/tr/2025.10/format/ (8.2) |
| Durations and delays | yes | `motion.press: { duration: 160ms, delay: 0ms, timingFunction: ease-out }` | `ms` only: `0.2s`, a range or a reference is an error. No nested groups. Exported only by `json-tailwind` | `docs/spec.md:137-143`; `model/handler.ts:40,148-159,472-514`; `tailwind/handler.ts:53-79` |
| The four curves | yes | `motion.ease-out: { timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)" }` | Accepts keywords, `steps()` and `cubic-bezier()`. The flat form `ease-out: "cubic-bezier(…)"` passes silently but is not exported | `model/handler.ts:41,155-157,490-501` |
| Springs (19 in `beui-style.md`) | as an extension | `springs.press: { stiffness: 500, damping: 30, mass: 0.6 }` | Own key: silent, unchecked, not exported. With `duration: 500ms`: `token-like-ignored` warning. Named `spring`: warned as a typo of `spacing`. Inside `motion`: a warning per property, values dropped. CSS `linear()`: error | `model/handler.ts:41,503-511`; `rules/unknown-key.ts:21-58`; `rules/token-like-ignored.ts:26,59-72` |
| Shadows | as an extension | `shadows.soft: "0 8px 24px -8px rgb(0 0 0 / 0.16)"`; the spec expects prose under Elevation & Depth | As text: silent, unchecked. Split into px values: `token-like-ignored` warning. Not exported | `docs/spec.md:412-425`; `rules/token-like-ignored.ts:21-72` |
| Opacity, blur, saturation | as an extension | `opacity.disabled: 0.5`; Google's glass example keeps `blur(20px)` in prose | Own key: silent for plain numbers, `token-like-ignored` for `50%` or `8px`. As a component property: a warning, but kept in the model. Not exported | `rules/broken-ref.ts:216-225`; `model/handler.test.ts:839-853`; `examples/atmospheric-glass/DESIGN.md:179-184` |
| Breakpoints | as an extension | `breakpoints.sm: 640px`. The spec only suggests `sm` to `xl` as group names, without widths | `token-like-ignored` warning. Not exported | `docs/spec.md:335,396,605` |
| Borders and focus rings | as an extension | Component properties such as `borderColor`, `borderWidth` | Warning, kept in the model, not exported. Focus-ring properties are proposed in #143 (open) | `rules/broken-ref.test.ts:41-50` |
| Reduced motion | as an extension | Prose: "Honor `prefers-reduced-motion`" | Nothing checks it. An extra property inside `motion` is a warning and is dropped | `docs/spec.md:457-466`; `model/handler.ts:503-511` |
| Variants and states | yes, flat | Separate entries: `button-primary`, `button-primary-hover` | Entries do not inherit, so a hover entry without `textColor` skips the contrast check. A nested `variants:` is a warning | `docs/spec.md:540-551`; `rules/contrast-ratio.ts:27-30` |
| Web, Flutter and egui differences | as an extension | No convention; a group named `flutter` is only a name | Treated like any custom key or group | `docs/spec.md:156` |
| References | yes | `{group.name}` as the whole value | Resolved in `colors`, `rounded`, `spacing` and `components`, not in `typography` or `motion`. A dangling one is an error in `components`; in the other three it is silent and the token vanishes. A component that references a custom key is an error. Exports write values, not links | `model/handler.ts:161-215,364-501,520-540`; `rules/broken-ref.ts:205-214` |

### Ways out of the file

| Output | Carries | Leaves out | Evidence |
|---|---|---|---|
| `css-tailwind` (Tailwind 4 `@theme`) | colours, font family, size, line height, tracking, weight, radii, spacing | motion | `tailwind/v4/handler.ts:64-101` |
| `json-tailwind`, alias `tailwind` (Tailwind 3) | the same, plus motion | only what all four leave out | `tailwind/handler.ts:29-79` |
| `dtcg` (DTCG 2025.10 JSON) | colours, spacing, radii, typography | motion | `dtcg/handler.ts:41-73` |
| `css-vars` | colours, spacing, radii | typography, motion | `css-vars/handler.ts:31-64` |
| All four | see the rows above | components, custom keys, unitless spacing numbers, `fontFeature`, `fontVariation`, references, prose | `model/handler.ts:138-144` and the rows above |
| JavaScript API, `@google/design.md/linter`, Node 18+ | `lint()` returns typed maps, plus raw custom keys in `unknownKeyValues` | the original colour strings. The CLI's own format list is fixed, and its `lint` command prints only findings | `linter/lint.ts:37-63`; `model/spec.ts:81-105`; `commands/lint.ts:50-55`; `packages/cli/package.json:22-38` |
| Rust, third party: crate `design-md` 0.2.0 (2026-12-21) | any front matter as a tree, flat names or CSS variables | egui is not among its dependencies | https://crates.io/crates/design-md |
| Dart, third party: `design:sync` in `magic` | colours as `{ light, dark }` pairs (17 known names), typography, px radii | named spacing, components | https://dev.to/anilcancakir/designmd-for-flutter-a-theme-from-one-file-a-lint-for-your-ai-agent-and-its-blind-spot-87n (2026-12-22) |
| Dart, third party: `design_builder` 1.0.1 | theme classes from W3C token JSON; "also works with Google Labs Design Tokens", without saying how | its page mentions no shadows, springs or curves | https://pub.dev/packages/design_builder (2026-05-04) |

### What bears on each possible role

| Role | Facts | Evidence |
|---|---|---|
| Single source | The API returns typed tokens and raw custom keys. The "as an extension" rows above get no schema. Broken YAML passes `lint` as a warning | `linter/lint.ts:78-121`; `model/spec.ts:97-98` |
| Generated from another source | `lint` can check the result. Google ships no importer: #28 (from DTCG) is closed, and its pull requests #34 and #40 were not merged | #28, #34, #40 |
| Human half beside a token file | An `@tokens.json` reference is checked for existence and for staying in the folder, not for content; pointing at one key is reserved for later. Nothing compares prose with tokens (#16, open) | `docs/spec.md:160-194`; `rules/broken-ref.ts:52-200` |

### Linter

| Rule | Severity | Fires when |
|---|---|---|
| Value checks, before the rules | error | a colour, radius, font size, weight, duration or easing is invalid; names collide; groups nest past 20 levels (`model/handler.ts:60-159`) |
| Parser | warning | the YAML is broken, or a top-level key appears twice. The token set is then empty and `lint` and `export` still exit 0, although the spec says to reject the file (`parser/handler.ts:153-182`; `linter/lint.ts:78-121`; `docs/spec.md:624`) |
| `broken-ref` | error | a component references a missing token, or an `@file` leaves the folder. Only a warning for an unknown component property or a missing file |
| `contrast-ratio` | warning | `backgroundColor` and `textColor` of one component are below 4.5:1 (WCAG AA). No 3:1 limit for large text or borders, no AAA, alpha ignored (`rules/contrast-ratio.ts:19-45`) |
| `missing-primary`, `missing-typography` | warning | colours exist, but no `primary`, or no typography |
| `orphaned-tokens` | warning | no component uses a colour; Material names are exempt |
| `section-order` | warning | known sections are out of order |
| `unknown-key` | warning | a top-level key is within two edits of a known one; every other custom key is silent |
| `token-like-ignored` | warning | a custom key holds a hex colour, a number with a unit, or a font property |
| `missing-sections`, `token-summary`, `omitted-rules` | info | no `spacing` or `rounded`; token counts; checks on `omitted` |

The rule list is `rules/index.ts:31-43`. Only errors make `lint` exit 1 (`commands/lint.ts:56`).

### Schema

| Key | Holds |
|---|---|
| `version`, `name`, `description`, `omitted` | text, and the groups left out on purpose. `version` is not checked |
| `colors` | a CSS colour |
| `typography` | `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`, `fontFeature`, `fontVariation` |
| `rounded` | px, em or rem |
| `spacing` | px, em, rem or a plain number; other text is kept without a finding |
| `motion` | `duration`, `delay`, `timingFunction` |
| `components` | `backgroundColor`, `textColor`, `typography`, `rounded`, `padding`, `size`, `height`, `width` |

Tokens live in front matter, in fenced `yaml` blocks, or both; the blocks merge (`docs/spec.md:17-22`). The first four token groups can nest (`docs/spec.md:156`).

### Body sections

In order: Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion & Micro-interaction, Voice & Content Strategy, Components, Do's and Don'ts. All are optional, and unknown headings are kept (`docs/spec.md:196-211,607-613`). No rule requires `name` or rejects a repeated heading, though the spec does the latter (`docs/spec.md:623`).

### Status and DTCG

| Topic | State on 2026-12-26 | Evidence |
|---|---|---|
| Version | npm 0.5.0 (2026-12-10); format `alpha`: "Expect changes to the format as it matures" | https://registry.npmjs.org/@google%2fdesign.md; `README.md:387-389` |
| Changelog | No file in the repository. GitHub releases stop at 0.4.0 (2026-07-27); the notes for 0.5.0 are in pull request #207 | https://github.com/google-labs-code/design.md/releases; https://github.com/google-labs-code/design.md/pull/207 |
| Motion | Added in 0.5.0 by #182. Open: #47, where springs and reduced motion are discussed and a collaborator wants no hard mapping to CSS, and #156 | https://github.com/google-labs-code/design.md/issues/47; https://github.com/google-labs-code/design.md/pull/182; https://github.com/google-labs-code/design.md/issues/156 |
| Dark mode | Open: #13 (a collaborator is "very supportive of multi-themes", 2026-05-01) and pull request #128 (`{ light, dark }` per token, in conflict with `main`) | https://github.com/google-labs-code/design.md/issues/13; https://github.com/google-labs-code/design.md/pull/128 |
| Shadows, breakpoints, variants | Open: #92, #154, #17. The shadow export #168 was closed unmerged on 2026-10-08 | https://github.com/google-labs-code/design.md/issues/92; https://github.com/google-labs-code/design.md/issues/154; https://github.com/google-labs-code/design.md/issues/17 |
| Role of the tokens | Open: #194 and pull request #204 | https://github.com/google-labs-code/design.md/issues/194; https://github.com/google-labs-code/design.md/pull/204 |
| Stitch's own docs | Describe an older format: hex colours only, no `motion`, 8 sections, 8 rules, 2 export formats | https://stitch.withgoogle.com/docs/design-md/specification.md; https://stitch.withgoogle.com/docs/design-md/cli.md |
| DTCG | "Inspired by" DTCG 2025.10: the same typed groups and `{path}` references, but no `$type` or `$value`. Export is one-way, and the project's own conformance test is skipped | `docs/spec.md:12-15`; `dtcg/conformance.test.ts:24-27` |
| What DTCG has beyond it | `duration`, `cubicBezier`, `transition` and `shadow` types, and light and dark contexts in a resolver module. No spring type | https://www.designtokens.org/tr/2025.10/format/; https://www.designtokens.org/tr/2025.10/resolver/ |
| Springs inside DESIGN.md, third party | `design-md-motion` 0.1 (draft) puts stiffness and damping under `motion.spring`, a shape that 0.5.0 warns about and drops | https://github.com/rishsadh/design-md-motion; `model/handler.ts:148-159,503-511` |

## Not found

- A stability promise or roadmap: `README.md`, `PHILOSOPHY.md`, `CONTRIBUTING.md`, the releases, Stitch's docs.
- Per-platform values, a dp or logical-pixel mapping, touch targets, haptics, or an official Dart or Rust reader: spec, source, and tracker searches for "platform", "flutter" and "rust".
- A command that checks an implementation. The CLI has `lint`, `diff`, `export` and `spec` (`packages/cli/src/index.ts:29-34`); `diff` compares two DESIGN.md files and skips motion (`commands/diff.ts:59-69`).
- Which format version Stitch itself accepts: its DESIGN.md and SDK pages.
- Not tried: running the linter, the exporters or any third-party package; validating DTCG output.

## Questions for the user

1. Who reads DESIGN.md: Stitch, coding agents, or only people?
2. Is sRGB enough, or must `accent`, `success` and `warning` stay wide-gamut?
3. May the token build depend on an alpha Node package?
