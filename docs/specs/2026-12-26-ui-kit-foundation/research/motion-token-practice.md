# motion-token-practice: How do well-known design systems name and write their motion tokens (curves, durations, springs, reduced motion), and does anyone do it inside a DESIGN.md file?

## Answer

- **Names:** Carbon, Primer, Atlassian and Adobe's draft name enter and exit. Only [Material](https://m3.material.io/styles/motion/overview/how-it-works) sorts by what changes: `spatial` (position, size) or `effects` (colour, opacity), each fast, default or slow.
- **Springs:** of the eight systems you listed, only Material (stiffness, damping ratio) and [Apple](https://developer.apple.com/documentation/swiftui/spring/init(duration:bounce:)) (duration, bounce) publish spring numbers, without a mass. Material's [site](https://m3.material.io/styles/motion/overview/specs) also lists a substitute curve and duration for each.
- **Trap:** `0.5 s, bounce 0.22` (beUI's morph) is stiffness 334 in [Motion](https://unpkg.com/motion-dom@12.43.0/dist/es/animation/generators/spring.mjs) but 158 in SwiftUI and [Flutter](https://github.com/flutter/flutter/blob/df2f99c347cf/packages/flutter/lib/src/physics/spring_simulation.dart#L70-L82).
- **Reduced motion:** a rule or a code default in all eight, never a second token set (first table).
- **Platforms:** only [Material](https://m3.material.io/styles/motion/overview/how-it-works) states a rule: the order of speeds is fixed, exact values may vary by device.
- **DESIGN.md:** motion is official since [0.5.0](https://github.com/google-labs-code/design.md/pull/182) (10 December 2026), but only duration, delay and timing function. Spring numbers raise a linter warning, a `linear()` curve an error (code read, not run).

## Details for the spec

Read on 26 December 2026; GitHub links are pinned to the commit I read. "Raw", "meaning" and "component" are the three tiers.

| System | Naming grammar | Tiers | A real token | Springs | Reduced motion | Evidence |
|---|---|---|---|---|---|---|
| Material 3 Expressive | `md.sys.motion.spring.<speed>.<spatial or effects>`. Speed follows size: fast for switches and buttons, default for sheets, slow for full screen. The scheme (`expressive` or `standard`) is picked per product and stays out of the name | meaning, component (`md.comp.button.small.pressed.container.corner-size.motion.spring.damping`) | expressive scheme: `SpringFastSpatialDamping = 0.6f`, `SpringFastSpatialStiffness = 800.0f` | stiffness + damping ratio | text rule for transitions: fade instead of sliding or scaling, no shape morphing | [Compose, tokens 41.1.19](https://github.com/androidx/androidx/blob/81a15b38f0c7/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/ExpressiveMotionTokens.kt#L24-L29); [button](https://github.com/material-components/material-web/blob/86a9ab8b346e/tokens/versions/latest/sass/_md-comp-button-small.scss#L38-L41); [sizes](https://github.com/material-components/material-components-android/blob/3271f491bca4/docs/theming/Motion.md#L47-L68); [transitions](https://m3.material.io/styles/motion/transitions/applying-transitions) |
| Apple SwiftUI | by feel: `smooth`, `snappy`, `bouncy` | raw | `snappy(duration: 0.5, extraBounce: 0.0)` on a base bounce of 0.15 | duration in seconds + bounce from -1 to 1 | text rule: tighten springs to cut bounce, follow the finger, fade instead of moving | iOS 17+: [snappy](https://developer.apple.com/documentation/swiftui/spring/snappy(duration:extrabounce:)); [accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Microsoft Fluent 2 | `duration<UltraFast to UltraSlow>`, `curve<Accelerate, Decelerate or EasyEase><Max, Mid or Min>` | raw | `curveDecelerateMax: 'cubic-bezier(0.1,0.9,0.2,1)'` | none | code: an animation may carry its own `reducedMotion` version; the default is 1 ms | [curves](https://github.com/microsoft/fluentui/blob/2a7b620d972d/packages/tokens/src/global/curves.ts#L3-L13), 2023-11-01; [types](https://github.com/microsoft/fluentui/blob/2a7b620d972d/packages/react-components/react-motion/library/src/types.ts#L10-L20) |
| IBM Carbon | `duration.<fast, moderate or slow>.<01 or 02>`, `easing.<standard, entrance or exit>.<productive or expressive>` | raw, plus four named moves (`surface.disclosure`, `contextual`, `expand`, `invoke`) | `easing.entrance.productive`: `[0, 0, 0.38, 0.9]` | none | code skips the animation; "intentionally not stored" in the data | 11.59.0, 2026-12-16: [tokens](https://github.com/carbon-design-system/carbon/blob/ea5518fc152c/packages/motion/tokens/motion.tokens.json#L42-L79); [moves](https://github.com/carbon-design-system/carbon/blob/ea5518fc152c/packages/motion/tokens/surfaces.tokens.json#L4-L46); [reduced](https://github.com/carbon-design-system/carbon/blob/ea5518fc152c/packages/motion/docs/surfaces.md#L454-L458) |
| GitHub Primer | `base.duration.<ms>` and `base.easing.<shape>` under `motion.<duration, easing or transition>.<purpose>` | raw, meaning | `motion.transition.exit`: `{motion.duration.short}` + `{motion.easing.exit}` (200 ms, `[0.7, 0.1, 0.75, 0.9]`) | none | rule stored with the token for AI tools: "MUST respect prefers-reduced-motion" | 11.10.1, 2026-12-07: [motion.json5](https://github.com/primer/primitives/blob/4f2d11ba644b/src/tokens/functional/motion/motion.json5#L122-L188) |
| Atlassian | `motion.<component>.<enter, exit, hovered, pressed…>.<side>`, over `motion.duration.<xxshort to xxlong>` and `motion.easing.<in, out or inout>.<practical, bold…>` | raw, meaning, component | `motion.popup.enter.top`: 150 ms, `cubic-bezier(0.4, 1, 0.6, 1)`, `SlideInTop8px` + `FadeIn0to100` | one curve, `motion.easing.spring`: a CSS `linear()` of 65 points, marked experimental | text rule: "motion is off and instant" | 20.17.0, 2026-12-17: [tokens](https://unpkg.com/@atlaskit/tokens@20.17.0/dist/cjs/artifacts/tokens-raw/atlassian-motion.js), lines 540-558 and 2090; [page](https://atlassian.design/foundations/motion) |
| Shopify Polaris (archived) | `motion-duration-<ms>`, `motion-<ease>`, `motion-keyframes-<name>` | raw | `motion-ease-out`: `cubic-bezier(0.19, 0.91, 0.38, 1)` | none | two rules in component CSS; nothing in the tokens or motion pages | [motion.ts](https://github.com/Shopify/polaris/blob/3f7954ae42fa/polaris-tokens/src/themes/base/motion.ts#L80-L97), 2023-09-26; [CSS 13.9.5](https://unpkg.com/@shopify/polaris@13.9.5/build/esm/styles.css) |
| Adobe Spectrum (draft) | `{motionRole}-{easing}-{scaleIndex}`, as in `enter-ease-out` | a grammar without tokens; values exist for web components only | `animation-duration-100`: `130ms` | none | text rule for large surfaces | 2026-12-22: [grammar](https://github.com/adobe/spectrum-design-data/blob/c4256ad94094/packages/design-data-spec/spec/taxonomy.md#L181-L201); [values](https://github.com/adobe/spectrum-design-data/blob/c4256ad94094/platforms/web-components/extensions/tokens/swc-only.tokens.json#L64-L71); [motion](https://github.com/adobe/spectrum-design-data/blob/c4256ad94094/docs/s2-docs/foundations/behavior/motion.md) |

Shared by several: raw values under purpose names, enter and exit, component tokens (Material, Atlassian), reduced motion as a rule. One vendor's own: spatial and effects (Material), productive and expressive (Carbon), names by feel (Apple).

### How the names tell movements apart

| System | Enter | Exit | Move, resize | Press, hover | Colour, opacity | Evidence |
|---|---|---|---|---|---|---|
| Material springs | not named | not named | `spatial` | not named | `effects` | table above |
| Material curves (older system) | `decelerate` | `accelerate` | no suffix | not named | not named | [Motion.md](https://github.com/material-components/material-components-android/blob/3271f491bca4/docs/theming/Motion.md#L120-L128) |
| Fluent 2 | `Decelerate` curve; `enter` only in the React API | `Accelerate` curve; `exit` only in the React API | not named | not named | not named | [Scale.ts](https://github.com/microsoft/fluentui/blob/2a7b620d972d/packages/react-components/react-motion-components-preview/library/src/components/Scale/Scale.ts#L22-L28) |
| Carbon | `entrance` | `exit` | `standard` | not named; `fast.01` is for "button and toggle" | not named; `fast.02` is for "fade in" | table above |
| Primer | `enter` | `exit` | `move`, `stateChange` | `hover`; press not named | `hover` | table above |
| Atlassian | `enter` | `exit` | `reposition` | `hovered`, `pressed` | listed inside the token: `BackgroundColor`, `Transform` | table above |
| Spectrum draft | `enter` | `exit` | `transition` | `transition` | not named | [motion-roles.json](https://github.com/adobe/spectrum-design-data/blob/c4256ad94094/packages/design-data/registry/motion-roles.json#L5-L36) |
| DESIGN.md 0.5.0 | `surface-enter` | `surface-exit` | not named | `state-change` | not named | `research\src\design-md\docs\spec.md:478-496` |

### How a spring is written

| Shape | Who | Units | Where springs are missing | Evidence |
|---|---|---|---|---|
| stiffness + damping ratio | Material | the key `damping` holds the ratio (1 = no overshoot), not a damping coefficient; no unit given for stiffness; mass is 1 | on the site only: expressive fast spatial becomes `0.42, 1.67, 0.21, 0.90` over 350 ms. One lab component uses a 21-point `linear()` over 350 ms instead | [Flutter's note](https://github.com/flutter/packages/blob/dc60278e14ba/packages/material_ui/lib/src/generated/motion_defaults_m3e.g.dart#L28-L34); [specs](https://m3.material.io/styles/motion/overview/specs); [lab](https://github.com/material-components/material-web/blob/86a9ab8b346e/labs/gb/components/buttongroup/_button-group-tokens.scss#L11-L34) |
| duration + bounce | Apple; Tamagui 3 (a web and native kit, not on your list) | Apple seconds, Tamagui ms; bounce 0 = no overshoot | Tamagui turns each into a CSS `linear()`; Apple says nothing on it | [presets.ts](https://github.com/tamagui/tamagui/blob/1d5e750ec5a1/code/core/animation-helpers/src/presets.ts#L3-L40) |
| one sampled curve | Atlassian | 65 points + a separate duration (250 ms on `motion.avatar.hovered`) | the sample is the token | table above |
| stiffness, damping, duration and easing in one token | Tanrei, a small system | ratio, ms, bezier | the substitute sits inside the token | [motion.md](https://tanrei.chnotchy.com/tokens/motion.md) |

By my arithmetic, Material's substitute curves keep each spring's overshoot but stray from it by up to 10% of the distance on the way.

| `0.5 s, bounce 0.22` read by | Stiffness / damping, mass 1 | What the duration means | Evidence |
|---|---|---|---|
| Motion, `duration` (beUI's morph and accordion) | 334.1 / 28.5 | time until the movement has died away | [spring.mjs](https://unpkg.com/motion-dom@12.43.0/dist/es/animation/generators/spring.mjs):46-112; `beui-style.md:84-95` |
| Motion, `visualDuration` (beUI's select and gooey popover) | 109.7 / 16.3 | one full swing takes 1.2 times this | same file, 135-148 |
| SwiftUI, Flutter | 157.9 / 19.6 | one full swing | [Spring](https://developer.apple.com/documentation/swiftui/spring); [Flutter](https://github.com/flutter/flutter/blob/df2f99c347cf/packages/flutter/lib/src/physics/spring_simulation.dart#L70-L82) |

### Values across platforms

| Who | Rule or practice | Evidence |
|---|---|---|
| Material, rule | "the spatial fast token will always be faster than default or slow, but the exact values of each token differ depending on if the device is a wearable, phone, or tablet" | [how it works](https://m3.material.io/styles/motion/overview/how-it-works) |
| Material, data | Expressive default spatial (ratio / stiffness) is 0.8 / 380 on phones, 0.75 / 350 on watches. Web and Android hold the same standard springs. The emphasized curve exists on Android; web and iOS are told to use `standard` | [watch](https://github.com/androidx/androidx/blob/81a15b38f0c7/wear/compose/compose-material3/src/main/java/androidx/wear/compose/material3/MotionScheme.kt#L259-L276); [web](https://github.com/material-components/material-web/blob/86a9ab8b346e/tokens/versions/latest/sass/_md-sys-motion.scss#L70-L105); [curves](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) |
| Apple | Nothing extra for iOS or macOS. Its glass effect reacts more to touch than to a trackpad. Easing on watchOS can't be changed | [motion](https://developer.apple.com/design/human-interface-guidelines/motion) |
| Skyscanner Backpack (not on your list) | Android, iOS and web read one set of three durations | [animations.json](https://github.com/Skyscanner/backpack-foundations/blob/67a2412e638f/packages/bpk-foundations-common/base/animations.json) |
| Tamagui 3 | One table for all since version 3. Before, `bouncy` was "Three different motions under one name" | [presets.ts](https://github.com/tamagui/tamagui/blob/1d5e750ec5a1/code/core/animation-helpers/src/presets.ts#L6-L8) |
| Coinbase CDS (not on your list) | Web and mobile share curves and durations. Springs aren't tokens there, and differ: tab stiffness is 170 on web, 160 on mobile | [web](https://github.com/coinbase/cds/blob/02e17bad3ac8/packages/web/src/tabs/Tabs.tsx#L55-L61); [mobile](https://github.com/coinbase/cds/blob/02e17bad3ac8/packages/mobile/src/tabs/Tabs.tsx#L59-L64) |

### Motion and themes in DESIGN.md files

| File | Motion | Springs | Themes, platforms, reduced motion | Evidence |
|---|---|---|---|---|
| The format, 0.5.0 | a flat map of purpose names | no field; `design-md-format.md:29` lists what the linter does with each way of adding one | colours may be grouped by `light` and `dark`, motion may not be grouped; reduced motion is a sentence | `research\src\design-md\docs\spec.md:139-156,457-496`; `research\src\design-md\packages\cli\src\linter\model\handler.ts:41,490-511` |
| Four public collections | no `motion:` block in the 441 files I read | none in a block | not checked | [awesome-design-md](https://github.com/VoltAgent/awesome-design-md/tree/990a5dcc995d/design-md), all 134; [e-commerce](https://github.com/xjli360/awesome-design-md-ecommerce/tree/e4dc419594fa), 120 of 2,734; [Japanese](https://github.com/kzhrknt/awesome-design-md-jp/tree/853d16247763), 120 of 739; [design-skills](https://github.com/bergside/awesome-design-skills/tree/f631a09b4fcc), all 67 |
| 72 public files with a `motion:` block | `surface-enter` in 70, `state-change` in 67, `surface-exit` in 43 | none in the block; 8 use a curve that overshoots | 44 group colours by light and dark; 64 mention reduced motion in prose | my count over 200 of the 315 files GitHub finds for `surface-enter`, a search that favours the format's own names |
| open-intelligent-ui | the same five names in all four files | none; `emphasis` is an overshooting curve in two of them | one file per theme, each with its own timings | [default](https://github.com/wzc520pyfm/open-intelligent-ui/blob/d7260a8d4bdb/design/default.DESIGN.md#L100-L115) |
| FSB | the same three tokens in both files | "No bounce, spring or scale-in" | one file for web, one for Android | [Android](https://github.com/fullselfbrowsing/FSB/blob/fd5df1327fae/android/design/DESIGN.md#L108-L117) |
| Herdr, iOS theme | two curves in the block | in prose: "omitted from YAML `motion` because DESIGN.md `Motion` only accepts `duration`/`delay`/`timingFunction`" | iOS only | [lines 426-436](https://github.com/RoacherM/wayne-herdr-mods/blob/2b1b5a07995c/ios/themes/apple/DESIGN.md#L426-L436) |
| Comma, Android | no front matter; names by use, such as `zoomOpen` | a table of stiffness and damping ratio | the same springs as on iOS and Mac, converted: stiffness = (2π / response)², same ratio | [section 6](https://github.com/AFK-surf/Comma/blob/09ee6ba01487/clients/apps/android/docs/DESIGN.md#L63-L95) |
| Sync UI, SnapDog, Genesis | names by speed or feel | three different places: `snappy: { type: spring, stiffness: 400, damping: 17 }` inside `motion`; flat `spring-stiffness: 300`; a private `genesis.motionProfile.spring` block | light and dark colours only | [Sync UI](https://github.com/AbhiVarde/syncui/blob/fd824cc4ef9e/public/design.md#L104-L108); [SnapDog](https://github.com/SnapDogRocks/snapdog/blob/8362de58fac1/DESIGN.md#L83-L90); [Genesis](https://github.com/agoncalvees/genesis-base/blob/1cafdb084705/design/DESIGN.md#L131-L155) |
| design-md-motion, an extension | `duration`, `easing`, `loop` and `intent` groups | `settle: { stiffness: 260, damping: 26 }`, mass 1 if left out | an intent can name its reduced behaviour, such as `fade` or `instant`. Older than 0.5.0, whose linter would warn about its groups | [SPEC.md](https://github.com/rishsadh/design-md-motion/blob/564c95498afc/SPEC.md#L98-L181) |

[Issue 47](https://github.com/google-labs-code/design.md/issues/47) is still open. Its comments ask for a spring type, and for reduced motion as a different behaviour, not a shorter time.

## Not found

- Springs in Fluent 2, Carbon, Primer, Polaris or Spectrum: absent from their token files and written guidance.
- Fluent motion tokens for Apple, Android or React Native: searched those repositories by file name, and Microsoft's code for `durationUltraFast`.
- A number for how far a value may differ between platforms, in any system.
- Motion tokens in Blue 3: no motion variable in its stylesheet, and its token page says "Coming soon" (`blue-tokens.md:7`).
- Not tried: running the DESIGN.md linter on a spring (I read its code), or comparing substitute curves on screen.

## Questions for the user

1. May one spring differ slightly between phone, web and desktop, as Material allows, or must it match everywhere?
2. Must our DESIGN.md pass its own linter without warnings? If so, a spring can't be one token inside its `motion` block.
