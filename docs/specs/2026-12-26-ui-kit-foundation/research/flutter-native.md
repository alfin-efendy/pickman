# flutter-native: what does Flutter 3.50.4's widgets layer give a shadcn-style kit without Material, and what must we write?

Paths are relative to `C:\Users\alfin\develop\flutter\packages\flutter\lib\src\`; those starting with `packages/`, `engine/` or `docs/` are relative to the SDK root. Everything holds for 3.50.4. "Since" is the first stable tag that contains the API, checked in the local git tags from 3.0 to 3.50; "≤3.0" means the oldest tag already had it.

## Answer

- **Depending on the SDK alone works.** `widgets/` imports neither design library. Both in-SDK copies are deprecated since 3.50 (`packages/flutter/lib/material.dart:17`), with no removal date.
- **Springs exist, but we drive them.** beUI's stiffness, damping and mass fit `SpringDescription` directly (`physics/spring_simulation.dart:27`). No implicit animation accepts a spring (`widgets/implicit_animations.dart:289`).
- **`duration 0.5, bounce 0.22` is a different spring in Flutter.** Motion resolves it to stiffness 334, damping 28.5; Flutter to 158 and 19.6, both with mass 1 (calculated, `physics/spring_simulation.dart:70`).
- **Reduced motion needs our own check.** `animateWith` ignores it (`animation/animation_controller.dart:821`), and iOS and Android set different flags (`widgets/media_query.dart:672`).
- **Overlay logic exists.** `RawMenuAnchor`, `RawTooltip` and `RawDialogRoute` open and dismiss; menu focus, roles and animation are ours (`widgets/raw_menu_anchor.dart:176`).
- **Missing entirely:** slider, switch, checkbox, tab state, toast, modal sheet, spinner, date picker, icon glyphs, and the text field's shell, handles and toolbar (searched `widgets/`).

## Details for the spec

| Behaviour | Widgets-layer feature | Since | What we still have to write |
|---|---|---|---|
| Material split | Frozen in April 2026; `material_ui` and `cupertino_ui` 1.0 came with [3.47](https://flutter.dev/blog/whats-new-in-flutter-3-47); in-SDK copies and their localization delegates deprecated in [3.50](https://flutter.dev/blog/whats-new-in-flutter-3-50) | 3.50 | Nothing. A library that imports neither runs in hosts on either side: no clashing types, no missing `Material` ancestor ([migration guide](https://docs.flutter.dev/release/breaking-changes/material-ui-and-cupertino-ui)) |
| App shell | `WidgetsApp` needs only `color`, plus `pageRouteBuilder` with `home` or `routes` (`widgets/app.dart:353`, `:414`). It adds shortcuts, focus traversal, `TapRegionSurface` (`:1835`) and a Navigator with its Overlay | ≤3.0 | Only for our example app: a page route, `textStyle` (else an empty style, `widgets/text.dart:81`) and a `HeroController` |
| Spring from stiffness, damping, mass | `SpringDescription`, `SpringSimulation`; the latter needs `package:flutter/physics.dart` (`widgets/scroll_physics.dart:30` exports only part) | ≤3.0; `snapToEnd` 3.29 | Tokens, and a tolerance per unit: the default 0.001 (`physics/tolerance.dart:20`) is very fine for pixels |
| Spring from duration and bounce | `SpringDescription.withDurationAndBounce`, SwiftUI's definition (`physics/spring_simulation.dart:53`) | 3.32 | Store [Motion 12.43.0's](https://raw.githubusercontent.com/motiondivision/motion/v12.43.0/packages/motion-dom/src/animation/generators/spring.ts) result: 334.1/28.51/1, the same as 344 ms with bounce 0.22 |
| Overshoot | `AnimationController.unbounded`; the default controller clamps (`animation/animation_controller.dart:939`) | ≤3.0 | Use unbounded where a spring overshoots. Calculated: bounce token 6.6 %, morph 2 %, press 0.4 %, layout and panel 0 |
| Interrupting a spring | `velocity` in units per second, 0 once stopped (`:408`); `animateWith` stops the old run first (`:827`) | ≤3.0 | Read value and velocity before building the next simulation; one controller per axis |
| Gesture into spring | Drag-end velocity in px/s, reported as 0 below 50 px/s or within touch slop (`gestures/monodrag.dart:1006`, `gestures/constants.dart:90`) | ≤3.0 | Divide by travel distance ([cookbook](https://docs.flutter.dev/cookbook/animation/physics-simulation)). To keep slow releases, use `RawGestureDetector`; `GestureDetector` exposes no fling limits |
| Implicit and exit animation | `AnimatedSwitcher`, `TweenAnimationBuilder` and others, on duration and curve | ≤3.0 | Spring versions, and keeping a leaving child mounted until its spring ends |
| Layout glide (tab pill) | `Hero`, only between routes (`widgets/heroes.dart:170`) | ≤3.0 | Measure both rects and spring between them |
| Blur on content | `ImageFiltered`, cheaper than `BackdropFilter` (`widgets/basic.dart:602`); turn `enabled` off at rest (`widgets/image_filter.dart:18`) | ≤3.0 | Sigma driven by our spring. beUI web animates or sets a `blur(…)` value in 56 component files, beUI native in none |
| Backdrop blur | `BackdropFilter`; `BackdropGroup` with `.grouped` shares equal blurs (`widgets/basic.dart:513`) | ≤3.0; 3.29 | Grouping. Impeller on Windows, 36 moving panels: p50 11.2 ms ungrouped, 3.9 ms grouped ([191207](https://github.com/flutter/flutter/issues/191207), open). On an iPhone 13 Pro Max, 13 different blurs in a resizing panel peaked at 2.3 GB, a single panel blur at 254 MB ([198336](https://github.com/flutter/flutter/issues/198336), 3.50.1, open) |
| Reduced motion | `MediaQuery.disableAnimationsOf` (Android), `reduceMotionOf` (iOS) | 3.10; 3.50 | One helper that reads both and fades instead. Only duration-based runs shorten by themselves (`animation/animation_controller.dart:651`) |
| Popover, menu, select | `RawMenuAnchor`, `MenuController`: anchor rect, outside taps, Escape, submenus, closes on scroll and resize (`widgets/raw_menu_anchor.dart:45`, `:525`, `:568`) | 3.32; open and close callbacks 3.35 | Placement with flip and shift, spring, focus and its return, roles, type-ahead, closing on Android back (no handler in the file) |
| Following an anchor | `OverlayPortal.overlayChildLayoutBuilder` gives anchor transform and overlay size (`widgets/overlay.dart:1941`); `CompositedTransformFollower` knows no screen edges (`widgets/basic.dart:2022`) | 3.32; ≤3.0 | Collision handling |
| Tooltip | `RawTooltip`: delays, long press, Escape, `positionDelegate` (`widgets/raw_tooltip.dart:462`) | 3.41 | Look. It runs on duration and curve (`:420`), so a spring has to be chained and finish within `reverseDuration` |
| Dialog | `RawDialogRoute`: barrier, back, only the top route takes focus (`widgets/routes.dart:2593`, `:1174`). A subclass can return a spring from `createSimulation` (`:272`) | ≤3.0; `createSimulation` 3.29; `barrierBuilder` 3.50 | Role, label, barrier label, `traversalEdgeBehavior: closedLoop` as Material sets it (`material/dialog.dart:1665`); `showGeneralDialog` has no such parameter (`widgets/routes.dart:2785`) |
| Bottom sheet, drawer | `DraggableScrollableSheet`, snapping at constant speed (`widgets/draggable_scrollable_sheet.dart:1131`) | ≤3.0 | Modal route, drag to dismiss, spring snapping, hand-over to scrolling |
| Toast | None; `Overlay` and `Dismissible` help | – | Queue, timing, swipe, live region |
| Outside taps | `TapRegion` with `groupId` and `consumeOutsideTaps`, which cannot stop screen-reader taps (`widgets/tap_region.dart:235`) | 3.7 | Nothing |
| Back gesture | `PopScope`, `handleStartBackGesture` (`widgets/binding.dart:126`) | 3.16; 3.22 | If we ship pages: iOS edge swipe is Cupertino's (`widgets/pop_scope.dart:43`), Android's predictive-back animation is Material's |
| Focus trap outside routes | `FocusScope`, which loops by default (`widgets/focus_manager.dart:1365`) | 3.10 | Initial focus and returning it |
| Accordion | `Expansible` (`widgets/expansible.dart:247`), duration and curve only | 3.32 | Own height animation if it has to spring |
| Radio | `RawRadio`; `RadioGroup` adds arrow keys, Tab behaviour and the group role (`widgets/radio_group.dart:57`, `:220`) | 3.35 | Painting |
| Switch, checkbox | `ToggleableStateMixin`: tap, keyboard, focus, hover. Its position runs 200 ms on a curve (`widgets/toggleable.dart:154`) | 3.24 | Painting, dragging, `checked` or `toggled` semantics, spring for the thumb |
| Slider | None | – | Drag, steps, keys, semantics |
| Text field | `EditableText` (`widgets/editable_text.dart:839`), `TextSelectionGestureDetectorBuilder` (`widgets/text_selection.dart:2234`), `SystemContextMenu` (newer iOS only), `RawMagnifier` | ≤3.0; ≤3.0; 3.24; 3.7 | What Material adds (`material/text_field.dart:1381-1861`): when handles show, cursor and selection colours, states, placeholder, counter, semantics. Also handles for iOS and Android, and a toolbar for Android and for iOS fields the system menu does not cover, such as read-only ones (`widgets/system_context_menu.dart:137`). Without `contextMenuBuilder` no menu shows (`widgets/editable_text.dart:2041`) |
| Selecting static text | `SelectableRegion`, requires `selectionControls` (`widgets/selectable_region.dart:240`) | 3.3 | The same handles and toolbar |
| Combobox | `RawAutocomplete`: overlay, arrow and page keys, result labels (`widgets/autocomplete.dart:171`) | ≤3.0 | List, filtering, empty state |
| Form | `Form`, `FormField`: validator, `forceErrorText`, `errorBuilder`, invalid state in semantics (`widgets/form.dart:516`, `:873`) | ≤3.0; 3.24; 3.32; 3.32 | Label, description and error layout |
| Press, hover, focus | `FocusableActionDetector` (`widgets/actions.dart:1171`), `Shortcuts`, `Actions`, `WidgetStatesController` | ≤3.0; `WidgetState` 3.22; `skipTraversal` 3.50 | Press state and scale, focus ring. In a scrollable, tap-down arrives up to 100 ms late (`gestures/tap.dart:212`) |
| Touch target | None; the 48 px constant is not exported (`widgets/constants.dart:19`) | – | A render object that widens the hit area, like Material's private one (`material/button.dart:447`) |
| Haptics | `HapticFeedback` from `package:flutter/services.dart` | ≤3.0; success, warning, error 3.41 | Whether to call it or offer callbacks, as beUI native does |
| Scrollbar, overscroll | `RawScrollbar`, automatic on desktop only; Android gets the glow (`widgets/scroll_configuration.dart:168`, `:189`) | ≤3.0 | A `ScrollBehavior` with our scrollbar and `StretchingOverscrollIndicator` |
| Tabs, carousel, reorder | `PageView`, `ReorderableList`; `TabController` is Material's | ≤3.0 | Tab state, keys, indicator |
| Spinner, progress | `RepeatingAnimationBuilder` | 3.41 | Painting, role and values |
| Semantics roles | `SemanticsRole`: tabs; dialog, menu, table, list, form, progress, radio group, status, alert; landmarks; slider | 3.29; 3.32; 3.35; 3.50 | Android maps only progress, slider, combo box, menu, list, radio group and menu items (`engine/src/flutter/shell/platform/android/io/flutter/view/RoleConfiguratorFactory.java:30`). iOS sources read no role, so flags such as `button` and `selected` must carry meaning. `comboBox`, `tooltip`, `dragHandle`, `spinButton` and `hotKey` throw in debug builds (`semantics/semantics.dart:196`, `:4218`) |
| Text scaling | `MediaQuery.textScalerOf`, `withClampedTextScaling` (`widgets/media_query.dart:1799`, `:1536`) | 3.16 | Heights that grow with text; `Icon` scales only on request |
| Built-in strings | `WidgetsLocalizations`: edit menu, reorder, search results; English only (`widgets/localizations.dart:168`, `:272`) | edit labels 3.32 | Our own strings (close, dismiss, loading). Translations need `flutter_localizations`, which adds `intl` |
| Icons | `Icon`, `IconData`, `IconTheme`, no glyphs; `IconData` cannot be subclassed (`widgets/icon_data.dart:24`) | ≤3.0; final 3.44 | An icon font in the package, or painted paths |

| Theming and testing fact | Evidence |
|---|---|
| `ThemeExtension` belongs to Material | `material/theme_data.dart:131` |
| The SDK's own Material-free pattern: a data class, an `InheritedTheme` subclass and a static `of`, as in `CupertinoTheme` | `cupertino/theme.dart:69`, `:141`; `widgets/inherited_theme.dart:36` |
| `OverlayPortal` content inherits the theme. A theme placed below the Navigator reaches a new route only through `InheritedTheme.capture` | `widgets/overlay.dart:1807`; `widgets/inherited_theme.dart:20` |
| Goldens compare pixel for pixel | `packages/flutter_test/lib/src/goldens.dart:118` |
| They differ by operating system, font and Flutter version | `packages/flutter_test/lib/src/matchers.dart:528` |
| `flutter test` draws with software Skia and test fonts unless given `--enable-impeller`, so a golden is not what a phone shows | `packages/flutter_tools/lib/src/test/flutter_tester_device.dart:112` |
| Shadows are off in widget tests | `packages/flutter_test/lib/src/binding.dart:2342` |
| `TestWidgetsApp` hosts tests without Material (since 3.50) | `packages/flutter_test/lib/src/test_widgets_app.dart:66` |
| Built-in checks for touch targets: 48 px Android, 44 px iOS | `packages/flutter_test/lib/src/accessibility.dart:785`, `:800` |

## Not found

- A removal date for in-SDK Material. The 3.47, 3.50, freeze and decoupling posts give none; `docs/contributing/Tree-hygiene.md:508` says removals are not planned.
- Official blur costs on phones: nothing in Flutter's best-practices or Impeller pages, only the two issues.
- Not tried: springs side by side, blur on a device, VoiceOver and TalkBack without roles, goldens on two machines.
- Context7 was unavailable and web search hit a rate limit, so I read known pages directly.

## Questions for the user

- What is the oldest Flutter version to support? 3.50 has everything listed; 3.41 lacks `reduceMotionOf`, `barrierBuilder` and the slider role; 3.35 also lacks `RawTooltip`.
- Keep beUI's blur on phones, or drop it as beUI native did?
