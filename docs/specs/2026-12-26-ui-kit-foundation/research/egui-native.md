# egui-native: for the look, motion and behaviour that beUI-styled shadcn-like components need, what does egui 0.38.1 provide by itself, what can be hand-written on top of it, and what is not possible?

Read from the source at tag 0.38.1 on 2026-12-26. Nothing was built or run. Paths are relative to `research/src/egui/crates/` unless they start with `research/`. "Computed" means calculated from the published formulas, not measured in egui. beUI file counts come from searching `research/src/beui/components`.

## Answer

- **Motion works as designed, but the springs are ours to write.** egui has timed tweens and 22 easing curves, no public spring. Its `exponential_out` stays within about 0.012 of `cubic-bezier(0.16, 1, 0.3, 1)` (computed). `egui/src/context.rs:3745-3833`, `emath/src/easing.rs:180`, [easings.net source](https://raw.githubusercontent.com/ai/easings.net/master/src/easings.yml)
- **Press scale, glides and popup scale-in work.** Text softens slightly while scaled, because its glyph images are stretched. `egui/src/ui.rs:3011-3036`, `epaint/src/lib.rs:136-148`
- **egui cannot blur what is behind or inside a component, or clip children to rounded corners.** Backdrop blur needs our own shader per renderer. A tint is the cheap stand-in. `epaint/src/lib.rs:129-131`, `egui-wgpu/src/renderer.rs:107-116`, [#9299](https://github.com/emilk/egui/issues/9299)
- **Overlay anchoring, flipping, outside click, Escape and the modal focus trap are native.** Exit animations, returning focus, and arrow keys outside menus are hand-written. `egui/src/containers/popup.rs:513-716`, `egui/src/memory/mod.rs:1042-1068`
- **Reduced motion is not readable through egui.** It takes an OS call, a crate or an app setting. No match in the repository; [mundy](https://docs.rs/mundy/latest/mundy/enum.ReducedMotion.html)
- **Upkeep recurs.** egui made five breaking releases in 2026, and widget crates must follow each one. `epaint/CHANGELOG.md:13-106`

## Details for the spec

### Motion

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Springs (stiffness, damping, mass) | One private, critically damped helper for scrolling. Tweens keep no velocity. | **Hand-written.** Keep value, velocity and last time per `Id` in `ctx.data_mut`. Press is underdamped (0.87); layout and panel are overdamped (1.09, 1.38), so the solver needs both cases. They settle to 1% in about 160, 320 and 390 ms (computed). | `egui/src/containers/scroll_physics.rs:323-335`; `egui/src/animation_manager.rs:12-26`; `egui/src/context.rs:1322`; `research/src/beui/lib/ease.ts:15-53` |
| `cubic-bezier(0.16, 1, 0.3, 1)` | `easing::exponential_out`. Bool tweens accept any `fn(f32) -> f32`. | **Native** (within about 0.012), or an exact hand-written curve. | `emath/src/easing.rs:397`; `egui/src/context.rs:3785-3811` |
| Tween a number | `animate_value_with_time`, linear only. | **Hand-written** for any other curve. | `egui/src/context.rs:3813-3833` |
| Delta time | `stable_dt`; the docs advise `.min(0.1)`. A repeated pass sees the same `time`, so step from `time - last_time`, as egui does. | **Native** | `egui/src/input_state/mod.rs:288-311`; `egui/src/data/input/raw_input.rs:135`; `egui/src/animation_manager.rs:54-62` |
| Repaint and idle cost | `request_repaint`. An idle app uses no CPU. Each animated frame lays out the whole window again, so endless loops (spinner, shimmer) never go idle. | **Native** | `research/src/egui/README.md:231-234`; `egui/src/context.rs:2134-2149` |
| Reduced motion | Nothing. The system light or dark theme is readable. | **Hand-written:** app setting, OS call, or `mundy` 0.2.3 (Windows, macOS, Linux). | [mundy](https://docs.rs/mundy/latest/mundy/enum.ReducedMotion.html); `egui/src/context.rs:2593-2597` |

### Painting

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Rounded rectangle, radius per corner | Four whole-number radii (`u8`). | **Native.** For a smoothly changing radius, build the outline with `path::rounded_rectangle`, which takes fractions. | `epaint/src/corner_radius.rs:11-24`; `epaint/src/tessellator.rs:558` |
| Stroke placement, translucent hairline | `StrokeKind`: inside, middle, outside. The fill stops where the stroke starts. | **Native**, if fill and stroke are painted as two shapes. `Frame` alone shows the page through the border. | `epaint/src/stroke.rs:113-122`; `epaint/src/tessellator.rs:1044-1240`; `egui/src/containers/frame.rs:457-483` |
| Soft shadow | `Shadow`: whole-number offset and blur, spread of 0 or more, one per `Frame`. The falloff is linear and capped at the box's short side. It is painted under the whole box, so it darkens translucent fills. | **Approximation:** stack several blurred `RectShape`s. A smaller one replaces negative spread. | `epaint/src/shadow.rs:9-60`; `epaint/src/shapes/rect_shape.rs:44-50`; `epaint/src/tessellator.rs:2110-2118` |
| Inset shadow | No such option. | **Approximation:** gradient texture inside the box. | `epaint/src/shadow.rs:9-27` |
| Gradients | `Shape::gradient_rect`: two colours, square corners. `with_texture` keeps rounded corners. `PathStroke::new_uv` colours a border by position. | **Hand-written** when rounded or with more stops. | `epaint/src/shapes/shape.rs:330-354`; `epaint/src/shapes/rect_shape.rs:154-162`; `epaint/src/stroke.rs:157-172` |
| Clip children to rounded corners | The clip is a plain rectangle. Only images and textures get round corners. | **Not possible.** Approximation: give each child its own radius. | `epaint/src/lib.rs:129-131`; `egui/src/widgets/image.rs:256` |
| Backdrop blur (31 beUI component files) | Nothing. A paint callback can read what is beneath it on glow (OpenGL), not on wgpu, which is eframe's default. | **Not possible in egui itself.** Approximation: a tinted surface. Or our own shader per renderer: two crates redraw the content offscreen on wgpu (both on egui 0.37). A fix in egui is an open draft. | `egui-wgpu/src/winit.rs:354`, `:989-1044`; `eframe/Cargo.toml:28-36`; [#9299](https://github.com/emilk/egui/issues/9299); [#9300](https://github.com/emilk/egui/pull/9300); [egui_styled](https://github.com/dspray95/egui_styled); [egui_glass](https://github.com/heonny/egui-glass) |
| Blur of swapping content (54 beUI component files) | Nothing. `blur_width` only softens rectangle edges. | **Approximation:** cross-fade with a small shift. Text can use a cached texture blurred on the CPU, as `egui_styled` does (it states 20 to 30 µs for a short label). | `epaint/src/shapes/rect_shape.rs:44-50`; [egui_styled](https://github.com/dspray95/egui_styled) |
| Opacity of a subtree | `Ui::set_opacity` changes the alpha of each shape on its own. | **Approximation:** overlapping shapes show through each other during a fade. | `egui/src/painter.rs:39-42`, `:201-208` |
| Scale or move a subtree | `with_visual_transform`, `set_transform_layer`, `transform_layer_shapes_after_rounding`. | **Native.** Prefer the after-rounding form: the plain one cuts radii to whole points (10 at scale 0.97 becomes 9) and snaps edges to pixels again. | `egui/src/ui.rs:3011-3036`; `egui/src/context.rs:3589-3655`; `egui/src/layers.rs:191-206`; `epaint/src/corner_radius.rs:240-249` |
| Sharp text while scaling | Glyph images are stretched, not redrawn. | **Approximation:** "slightly blurrier" until the scale is back at 1. | `epaint/src/lib.rs:141-145`; `epaint/src/shapes/text_shape.rs:109-170` |
| Smooth glide of a tab pill | Rectangles and text snap to whole pixels by default. | **Native** with `with_round_to_pixels(false)`. Reserve the pill's shape first, fill it in after the tabs are laid out. | `epaint/src/tessellator.rs:693-708`; `egui/src/layers.rs:141-156` |
| Rotate or stretch a subtree | A transform holds one scale and one offset. | **Not possible** as one transform. Single rectangles, texts and images can rotate on their own. | `emath/src/ts_transform.rs:11-17`; `epaint/src/shapes/rect_shape.rs:57-58` |
| Icons, check marks | Open paths and Bézier curves. Fill for convex shapes only. Mitre joins, no round line ends. | **Hand-written**, with small discs as round ends. SVG through `egui_extras` adds `resvg`. | `epaint/src/shapes/path_shape.rs:16`; `epaint/src/tessellator.rs:419`, `:1252`; `egui_extras/Cargo.toml:63` |
| Custom shader | `PaintCallback`. A callback made for the other renderer is not drawn. | **Hand-written** once per renderer. Adds `egui-wgpu` or `egui_glow` to the kit. | `epaint/src/shapes/paint_callback.rs:69-74` |

### Text

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Weights, variable fonts | `RichText::variation("wght", 600.0)` and `FontTweak::coords`. `FontId` has no weight, and `strong()` only changes the colour. | **Native.** Register one family per weight from the same font bytes. | `egui/src/widget_text.rs:200-215`, `:250`; `epaint/src/text/font_tweak.rs:75-81`; `epaint/src/text/font_id.rs:12` |
| Letter spacing, line height | `extra_letter_spacing` and `line_height`, both in points. | **Native** | `epaint/src/text/text_layout_types.rs:497-513` |
| Digits of equal width (123 beUI component files) | No switch for OpenType features. A pull request is open. | **Hand-written:** one fixed-width cell per digit. | `epaint/src/text/text_layout.rs:1665-1666`; [#8843](https://github.com/emilk/egui/pull/8843) |
| Fallback fonts | An ordered list per family. eframe adds system fonts. | **Native** | `epaint/src/text/font_definitions.rs:50-59`; `eframe/Cargo.toml:88` |
| Embedding cost | TTF or OTF bytes. Inter variable is 877 kB, Plus Jakarta Sans variable 176 kB. | **Native** | `epaint/src/text/font_data.rs:12-20`; [Inter](https://github.com/google/fonts/tree/main/ofl/inter); [Plus Jakarta Sans](https://github.com/google/fonts/tree/main/ofl/plusjakartasans) |

### Overlays

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Layer order | Background, Middle, Foreground, Tooltip, Debug. | **Native** | `egui/src/layers.rs:10-27` |
| Anchor and flip | `RectAlign` with 12 placements. `find_best_align` is public, so our own overlays can use it. | **Native** | `emath/src/rect_align.rs:118`, `:272`; `egui/src/containers/popup.rs:513-541` |
| Outside click, Escape | `PopupCloseBehavior`. Escape always closes. Only one popup at a time can use the built-in open state. | **Native.** Use `open_bool` for more than one. | `egui/src/containers/popup.rs:75-91`, `:695-697`, `:757` |
| Entrance animation | `Area` fades in. `Popup` cannot switch that off, and its first pass is invisible, for measuring. | **Hand-written** on `Area` with `fade_in(false)`. | `egui/src/containers/area.rs:385-392`, `:432-437`; `egui/src/containers/popup.rs:632` |
| Exit animation | `Popup` vanishes at once. `Window` fades out by being shown until it is transparent. | **Hand-written** the same way, with `interactable(false)`. A `Modal` would keep blocking input meanwhile. | `egui/src/containers/popup.rs:582-584`; `egui/src/containers/window.rs:645-655`; `egui/src/containers/area.rs:250-260` |
| Focus trap | `Modal`, or the public `set_modal_layer`. | **Native.** First focus and returning focus to the trigger are hand-written. | `egui/src/containers/modal.rs:84-87`; `egui/src/memory/mod.rs:1042-1068` |
| Tooltip | Delay and grace period, on hover only. | **Native** on hover, **hand-written** on keyboard focus. | `egui/src/containers/tooltip.rs:389-400` |

### Layout and text input

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Size before painting | Containers know theirs one pass late, single widgets at once. | **Native.** `request_discard` hides the wrong pass (2 passes at most by default). | `research/src/egui/README.md:215-227`; `egui/src/context.rs:2317-2352` |
| Centre a group | `Aligned` measures invisibly, then places. | **Native** | `egui/src/containers/aligned.rs:6-12` |
| Equal widths | `Ui::columns` splits the available width. | **Hand-written** when the widest label decides: measure with `ContainerAtom::measure`, then set `min_size`. | `egui/src/ui.rs:2777-2806`; `egui/src/atomics/container_atom.rs:96-110` |
| Wrapping | `horizontal_wrapped`. Inside one widget, only one atom may shrink or wrap. | **Native** | `egui/src/ui.rs:2626`; `egui/src/atomics/container_atom.rs:203-210` |
| Atom types | `WidgetAtom` (formerly `AtomLayout`) and `ContainerAtom`, holding text, image, paint and nested-widget atoms. | **Native** base for buttons, tabs and menu items. | `egui/src/atomics/atom_kind.rs:46-110`; `egui/src/atomics/widget_atom.rs:300-303` |
| Restyle `TextEdit` | Frame, margin, colours, font, hint, prefix, suffix, own text layout. Caret and selection colours come from `Visuals`. | **Native.** No gliding caret and no rounded selection. | `egui/src/widgets/text_edit/builder.rs:224-443`; `egui/src/style/text_style.rs:142-157`; `egui/src/style/visuals.rs:294-300` |

### Keyboard and accessibility

| Need | What egui 0.38.1 has | Verdict | Evidence |
|---|---|---|---|
| Focus order, focus ring | Order of the code. `focused_via` tells Tab from a click. | **Native** | `egui/src/memory/mod.rs:675-715`; `egui/src/response.rs:414-434` |
| Arrow keys | They jump to the nearest widget within 45°. Menus step up and down, and left and right through submenus. | **Hand-written** for tabs, radio groups and lists: `EventFilter`, `request_focus`, and `Sense::CLICK` for items Tab should skip. | `egui/src/memory/mod.rs:729-803`; `egui/src/containers/menu.rs:232-287`; `egui/src/data/input/event_filter.rs:13-36`; `egui/src/sense.rs:58` |
| Screen readers | AccessKit. `widget_info` sets role, name and state; `accesskit_node_builder` sets the rest (expanded, live, position in set). | **Native** | `research/src/egui/docs/accessibility.md`; `egui/src/response.rs:977-1006`; `egui/src/context.rs:4239`; [accesskit Node](https://docs.rs/accesskit/latest/accesskit/struct.Node.html) |

### Theming, API and testing facts

| Topic | Fact | Evidence |
|---|---|---|
| Theming | `Style` and `Visuals` are app-wide, one set for dark and one for light. The default follows the OS. | `egui/src/context.rs:2656-2725`; `egui/src/memory/theme.rs:75` |
| Theming | Overriding them restyles the host app. A scoped `ui.style_mut()` does not reach popups or windows, which start from the app-wide style. `Popup::style` can pass it on. | `egui/src/ui.rs:136`; `egui/src/containers/window.rs:635`; `egui/src/containers/popup.rs:456` |
| Theming | Built-in widgets have one state for both pressed and focused. | `egui/src/widget_style/mod.rs:212-221` |
| Theming | The new `StyleProvider` sits behind the `experimental` feature and covers button, separator, checkbox and text edit only. | `egui/Cargo.toml:51-55`; `egui/src/theme/default_style.rs:24-29` |
| Theming | A widget that paints itself needs no overrides. A reused `TextEdit` still reads `Style`. | `egui_demo_lib/src/demo/toggle_switch.rs`; `egui/src/theme/default_style.rs:113-170` |
| API | Widgets are builders that implement `Widget` and return `Response`. Containers take a closure in `.show(…)` and return `InnerResponse`. | `egui/src/widgets/mod.rs:57-79`; `egui/src/containers/area.rs:446-456` |
| API | Breaking releases in 2026: 0.34 on 26 March, 0.35 on 25 June, 0.36 on 5 August, 0.37 on 15 October, 0.38 on 1 December. Stated pace: every two months or so. | `epaint/CHANGELOG.md:13-106`; `research/src/egui/RELEASES.md:3` |
| API | Widget crates publish a new incompatible version for each egui release they support. For 0.38: `egui_plot` and `egui_commonmark` the same day, `egui_dnd` and `egui_dock` a day later, `egui_flex` after 13 days. `egui-notify` and `egui_styled` are still on 0.37. | [egui_plot](https://crates.io/api/v1/crates/egui_plot/versions); [egui_commonmark](https://crates.io/api/v1/crates/egui_commonmark/versions); [egui_dnd](https://crates.io/api/v1/crates/egui_dnd/versions); [egui_dock](https://crates.io/api/v1/crates/egui_dock/versions); [egui_flex](https://crates.io/api/v1/crates/egui_flex/versions); [egui-notify](https://crates.io/api/v1/crates/egui-notify/versions); [egui_styled](https://crates.io/api/v1/crates/egui_styled/versions) |
| API | A library crate leaves `default_fonts` off, because the app decides. The minimum Rust version is 1.95. | `egui/Cargo.toml:44-49`; `research/src/egui/Cargo.toml:28` |
| Testing | Snapshots need the `wgpu` and `snapshot` features and a graphics adapter. Software adapters are preferred, and Windows always has one. | `egui_kittest/README.md:101`; `egui_kittest/src/wgpu.rs:29-50`; `egui_kittest/Cargo.toml:51` |
| Testing | egui's own CI runs its tests on macOS only, keeps the images in Git LFS, and allows more difference on other systems. | `research/src/egui/.github/workflows/rust.yml:247-255`; `research/src/egui/.gitattributes:3`; `research/src/egui/kittest.toml:3-10` |
| Testing | One step is 0.25 s, and `run()` panics when 4 steps are not enough. Springs must stay stable at that step, and endless animations need `run_steps`. | `egui_kittest/src/builder.rs:46-47`; `egui_kittest/src/lib.rs:457-484`, `:618` |
| Testing | An input without an accessible name fails the test by default. | `egui_kittest/README.md:78-88` |

## Not found

- A reduced-motion setting: searched the whole repository and egui's issues.
- An issue or plan for rounded clipping of any content, true subtree opacity, or inset shadows: searched egui's issues, and its discussions for the first. Only rounded images were done ([#721](https://github.com/emilk/egui/issues/721)).
- A merge date for backdrop reading (#9300, a draft) or font features (#8843). Both are open.
- Not tried, because nothing was built: how visible the softer text and the radius jump are at 0.97, the cost of animating a full page, and whether snapshots match across Windows, macOS and Linux.

## Questions for the user

1. Must the kit support only eframe's default renderer (wgpu), or the OpenGL one (glow) too?
2. Is real backdrop blur needed on desktop, or is a tinted surface enough?
3. May the kit add a small dependency to read the OS reduced-motion setting, or should the app pass it in?
4. Should the kit follow every breaking egui release, or stay on one version?
5. Which desktop systems matter, and which one sets the reference snapshots?
