# parity-practice: How is one design system kept in sync across platforms written in different languages (TypeScript and CSS, Dart, Rust), and how do the ways compare for a very small team?

Read on 2026-12-26 in docs and source code; nothing was run.

## Answer

I found no general token compiler with both Dart and Rust built in, so in every way below the Rust output is code the team writes.

### 1. Token pipeline

"Build" is the kit's own build. No way here adds a dependency for the kit's users.

| Way | Cost to adopt | Cost to run | Rules out | A platform added later | Licence | Maturity |
|---|---|---|---|---|---|---|
| **By hand**: constants retyped per platform | Nothing to build | Each change is typed once per platform, and no check fails when they differ. beUI's native file "mirrors" the web one and has 4 of its 8 springs ([web](https://github.com/starc007/ui-components/blob/0820a358bf817735809e2574f9477344df14665a/lib/ease.ts), [native](https://github.com/starc007/beui-native/blob/2398ef944a08417486b57e2882cb7d887a8b1c3e/src/styles/motion.ts), 2026-12) | One edit that reaches every platform | One more copy | None needed | beUI (web and React Native). [Armature](https://github.com/svetzal/armature-egui/blob/main/UX-CONTRACT.md) copies its stylesheet's values into Rust for egui (2026-12) |
| **Style Dictionary** 5.8.1 (2026-12-16), with your own formats | Config, and a Rust format. [creo-ui](https://github.com/chronista-club/creo-ui/blob/nightly/transforms/config.rust.ts) has 137 lines for web and 440 for Rust, themes included | [Node 22 and 13 direct npm packages](https://github.com/style-dictionary/style-dictionary/blob/v5.8.1/package.json) in the build | DTCG 2025.10 theme resolver files and gradients, still [open](https://github.com/style-dictionary/style-dictionary/issues/1590) on 2026-12-23 | Compose, Swift, Android and React Native outputs [are built in](https://styledictionary.com/reference/hooks/formats/predefined/) | Apache-2.0 | 14.3M npm downloads in 30 days. Used by [Primer](https://github.com/primer/primitives/blob/main/package.json) (web only) and creo-ui (one person) |
| **Terrazzo** 2.11.0 (2026-11-27), with your own plugins | Config, a Dart plugin and a Rust plugin ([plugin API](https://terrazzo.app/docs/reference/plugin-api/)) | Node and 18 direct npm packages in the build. One person wrote 606 commits, the next person 21 | Ready native output beyond colour | [Swift](https://github.com/terrazzoapp/terrazzo/blob/main/packages/plugin-swift/src/index.ts) and [Compose](https://terrazzo.app/docs/integrations/android/) plugins exist, for colours only | MIT | 1.8M npm downloads in 30 days. Reads [every DTCG 2025.10 type](https://terrazzo.app/docs/reference/tokens/) and resolver files |
| **Own generator**: DTCG JSON in, one emitter per language | A reader, aliases, colour maths and emitters. XDS has [606 lines](https://github.com/kjmin-dev/xds/blob/main/tools/design-build/src/model.ts) to read tokens, then about [500 for Dart and 540 for Rust](https://github.com/kjmin-dev/xds/blob/main/tools/design-build/src/emit.ts), icons and themes included | Nothing beyond Node ([XDS](https://github.com/kjmin-dev/xds/blob/main/docs/design-system.md)), or Rust with one crate ([OITO2](https://github.com/oito2/oito2_ui/tree/main/generator)). The team follows DTCG's changes itself | Fixes and formats made by others | One more emitter: about 410 lines for Kotlin and 570 for Swift in XDS | Your own | Flutter makes its [Material package](https://github.com/flutter/packages/tree/main/packages/material_ui/tool/gen_defaults) this way from Google's data (1.14.0, 2026-12-14). XDS (MIT), [Tanrei](https://tanrei.chnotchy.com/project/how-tanrei-is-built/) (Apache-2.0) and OITO2 (GPL-3.0) are each one person's work, begun since October 2026 |

What each way can express:

| Way | Physical springs | oklch | Dart | Rust |
|---|---|---|---|---|
| **By hand** | Yes, retyped | In CSS; converted by hand for the others | By hand | By hand |
| **Style Dictionary** | No type and no transform; you write one | Reads it and writes `oklch()` since [5.3.0](https://github.com/style-dictionary/style-dictionary/blob/v5.8.1/CHANGELOG.md); [maps it to sRGB](https://github.com/style-dictionary/style-dictionary/blob/v5.8.1/lib/common/transform-utils/colors.js) for Dart | [`flutter/class.dart`](https://styledictionary.com/reference/hooks/formats/predefined/) is built in, for colour, size and text. Curves, durations and shadows are yours to add | Not built in |
| **Terrazzo** | No type; a custom `$type` [gets through](https://github.com/terrazzoapp/terrazzo/blob/main/packages/parser/CHANGELOG.md) (2.7.0) and your plugin reads it | Yes | Not built in | Not built in |
| **Own generator** | Yes. XDS writes stiffness and damping to both; Flutter's writes [`SpringDescription`](https://github.com/flutter/packages/blob/main/packages/material_ui/tool/gen_defaults/templates/motion_template.dart) | If you write or add the conversion. XDS [rejects it](https://github.com/kjmin-dev/xds/blob/main/tools/design-build/src/model.ts) and takes sRGB only | Yes | Yes |

### 2. Distribution

| Way | Cost to adopt | Cost to run | Rules out | Licence | Maturity |
|---|---|---|---|---|---|
| **Packages** on npm, pub.dev and crates.io | An account and a release job for each registry. The first version goes up by hand on [pub.dev](https://dart.dev/tools/pub/automated-publishing) and [crates.io](https://crates.io/docs/trusted-publishing); after that GitHub Actions can publish without a stored secret | A crate version [can't be deleted](https://doc.rust-lang.org/cargo/reference/publishing.html). The egui crate needs a release for each egui minor: [five in 2026](https://crates.io/crates/egui/versions) | Changing a component's inside without a fork | Your own | The normal way on all three. Kits there now: [Forui](https://pub.dev/packages/forui) 0.28.1 on pub.dev, [shadcn-egui](https://github.com/oetiker/shadcn-egui) 0.12.0 on crates.io |
| **Copied source** | Svelte: the [shadcn CLI](https://ui.shadcn.com/docs/registry), [shadcn-svelte's registry](https://www.shadcn-svelte.com/docs/registry) ("experimental") or [jsrepo](https://www.jsrepo.dev/docs/languages). Dart and Rust: a small CLI of your own ([beUI's](https://github.com/starc007/beui-native/blob/2398ef94/cli/index.mjs) is 338 lines), or the shadcn CLI, which since 2.9.0 [writes any file as it is](https://ui.shadcn.com/docs/registry/examples#universal-items) when the file has a `target` | Users get a fix only by copying again. With the shadcn CLI they need Node, and it [adds npm packages only](https://ui.shadcn.com/docs/registry/registry-item-json), so `pubspec.yaml` and `Cargo.toml` are edited by hand | Fixes by upgrade | shadcn 4.24.1, shadcn-svelte 1.8.2 and jsrepo 3.8.5 are MIT | Common on the web. Dart: small CLIs such as [flutter_shadcn_cli](https://pub.dev/packages/flutter_shadcn_cli) 0.2.7 (202 downloads in 30 days). Rust: [`dx components add`](https://github.com/DioxusLabs/dioxus-components), made for Dioxus |
| **Both** | The packages, and a command that copies one component out | Two exits to test. XDS [compares each package with its copied source](https://github.com/kjmin-dev/xds/blob/main/docs/why-xds.md), pixel by pixel | Nothing; the costs add up | As above | XDS ([`xds eject`](https://github.com/kjmin-dev/xds/blob/main/docs/library.md), "preview"), Dioxus, [Forui](https://forui.dev/docs/guides/using-forui-a-la-shadcn-ui) (a CLI copies styles, `dart pub unpack` copies everything) |

### 3. Contract and parity checks

| Way | Proves | Doesn't prove | Cost to adopt | Cost to run | Seen in |
|---|---|---|---|---|---|
| **Contract in prose** | Every platform is built from the same text | That the code follows it | A Markdown contract and a parity list | People read it and compare screenshots by eye | [Armature](https://github.com/svetzal/armature-egui/blob/main/UX-CONTRACT.md) (2026-12): a script checks that both repositories hold the same file |
| **Contract as JSON**, checked per platform | Each platform has the same components, options and events | Behaviour and looks. XDS also asks for a marked test per listed behaviour | One JSON file, and a test per platform that reads its source: 129 lines in [Dart](https://github.com/kjmin-dev/xds/blob/main/flutter/ui/test/api_contract_test.dart), 350 in [Rust](https://github.com/kjmin-dev/xds/blob/main/crates/acme-ui/src/api_contract.rs) | Every API change edits the JSON. XDS records 240 platform differences for 111 components | [XDS](https://github.com/kjmin-dev/xds/blob/main/design/components.json) 1.9.0 (2026-12-24); [Adobe](https://github.com/adobe/spectrum-design-data/blob/main/packages/design-data/components/button.json), `1.0.0-draft` |
| **Shared test cases** in JSON | The same input gives the same result or state | Looks and motion | The cases, and a small runner per platform | Each new rule needs cases | [OITO2](https://github.com/oito2/oito2_ui/blob/main/spec/README.md) 0.8.0 (2026-12-26), 43 suites; [Adobe](https://github.com/adobe/spectrum-design-data/blob/main/packages/design-data-spec/conformance/behavior/switch.json), draft. Outside design systems, [Yoga](https://github.com/facebook/yoga#adding-tests) and [Taffy](https://github.com/DioxusLabs/taffy/blob/main/CONTRIBUTING.md) make tests from HTML fixtures |
| **Screenshots** | One platform did not change by accident | That platforms match. Pictures differ [between operating systems](https://api.flutter.dev/flutter/flutter_test/matchesGoldenFile.html) even with one toolkit | [Playwright](https://playwright.dev/docs/test-snapshots), Flutter goldens and [egui_kittest](https://github.com/emilk/egui/blob/0.38.1/crates/egui_kittest/README.md) | Baselines per platform, made and checked in one fixed environment | All three toolkits. Across toolkits Adobe [compares measured numbers](https://github.com/adobe/spectrum-design-data/blob/main/docs/visual-comparison.md) instead: size ±1, colour ±3 |

**Settled.** DTCG 2025.10 is the common token format: stable since 2025-10-28, though [not a W3C standard](https://www.designtokens.org/tr/2025.10/format/). Microsoft [archived its own pipeline](https://github.com/microsoft/fluentui-token-pipeline) after moving to it. XDS, OITO2 and Tanrei all commit the generated files, with a check that fails when they are stale.

**Not settled.** DTCG has no spring type; an editor called motion ["next on the roadmap"](https://github.com/design-tokens/community-group/issues/158#issuecomment-4948238348) on 2026-07-11. No contract format is standard: Adobe's is a draft, [Tokens Studio's](https://components.lab.tokens.studio/spec) a release candidate (2026-10-27).

**One vendor's opinion.** Behaviour as test vectors and numbers rather than pixels (Adobe); sRGB only (XDS).

**Limit.** The small kits (XDS, OITO2, Tanrei, creo-ui, Armature) are each one person's work and under nine months old. They show that it can be built, not what years of upkeep cost.

## Details for the spec

**Token files.** `.tokens.json` is a recommended extension. The [13 types](https://github.com/design-tokens/community-group/blob/main/schemas/src/2025.10/format/tokenType.json) have none for springs, opacity, text or true/false. Sizes are `px` or `rem`. Light and dark are separate files, joined by a [resolver file](https://www.designtokens.org/tr/2025.10/resolver/) or by the generator.

**A spring in a token file.** Two valid forms are in use. Two `number` tokens, as in [XDS](https://github.com/kjmin-dev/xds/blob/main/design/tokens/base.json) (Google's Material tokens [carry the same pair](https://github.com/material-components/material-web/blob/main/tokens/versions/latest/sass/_md-sys-motion.scss)):

```json
"default": { "$type": "number", "stiffness": { "$value": 700 }, "damping": { "$value": 0.9 } }
```

Or a `transition` token with the physics in `$extensions`, so other tools use the curve ([needless-ui](https://github.com/needless-ui/needless-ui/blob/main/packages/tokens/README.md) 0.11.1):

```json
"bouncy": {
  "$value": { "duration": { "value": 490, "unit": "ms" }, "delay": { "value": 0, "unit": "ms" }, "timingFunction": [0.62, 2.35, 0.21, 0.69] },
  "$extensions": { "com.needlessui.spring": { "stiffness": 300, "damping": 14, "mass": 1 } }
}
```

`"$type": "spring"` ([Motif](https://motif-ui-kappa.vercel.app/docs/tokens)) fails the official schema, whose type list is closed.

**Two traps.** `damping` is a ratio in Material and XDS, but a coefficient in Flutter, Motion and beUI: ratio × 2 × √(stiffness × mass). And `duration` with `bounce` is not one spring: beUI's 0.5 s with bounce 0.22 works out as stiffness 158 in [Flutter](https://github.com/flutter/flutter/blob/3.50.4/packages/flutter/lib/src/physics/spring_simulation.dart) and 334 in [Motion](https://github.com/motiondivision/motion/blob/main/packages/motion-dom/src/animation/generators/spring.ts).

**Colour and shadow.** Flutter has [sRGB and Display P3](https://api.flutter.dev/flutter/dart-ui/ColorSpace.html). egui 0.38.1 has [8-bit sRGB](https://github.com/emilk/egui/blob/0.38.1/crates/ecolor/src/color32.rs), and one [shadow](https://github.com/emilk/egui/blob/0.38.1/crates/epaint/src/shadow.rs) per frame in whole points, without negative spread or inset.

**Flutter sizes.** Style Dictionary's [built-in transform](https://github.com/style-dictionary/style-dictionary/blob/v5.8.1/lib/common/transforms.js) multiplies by 16 whatever the unit, so `8px` would become `128.00`.

**Folders seen.**

| Kit | Layout |
|---|---|
| XDS | `design/tokens`, `design/components.json`, `design/build.json` (output paths), `tools/design-build`, `packages/ui-svelte`, `flutter/ui`, `crates` |
| OITO2 | `tokens`, `spec`, `conformance`, `generator`, `packages/{dart,rust,npm}` |
| creo-ui | `tokens`, `transforms/config.{web,swift,rust}.ts`, `packages` |

## Not found

- A general compiler with Dart and Rust built in. Looked at Style Dictionary, Terrazzo, [Kento](https://github.com/tamesystems/kento), [Airframe](https://github.com/c65llc/airframe), npm, crates.io and GitHub. [Pantoken](https://pantoken.app/guide/cli) writes both, egui included, for its own themes.
- A copy-the-source CLI for egui, on crates.io or the web.
- A check that web, Flutter and Rust look the same. XDS says its checks do [not prove it](https://github.com/kjmin-dev/xds/blob/main/docs/why-xds.md).
- Adobe's vectors run against its React or iOS components; its repository has only the reference runner.
- The token sources of Material (an internal Google database) and Fluent (a private repository).
- Not tried: any generator, and `shadcn add` with a `.dart` or `.rs` file.
- Context7 was not available; I used official docs and source.

## Questions for the user

1. Which platforms come after phase one? Ready outputs differ most there.
2. Should users own and edit the component source, as with shadcn and beUI, or get fixes by upgrading?
3. May Flutter and egui users be asked to have Node to copy a component in?
4. Must the three look the same to the pixel, or is it enough to share values, names and behaviour?
