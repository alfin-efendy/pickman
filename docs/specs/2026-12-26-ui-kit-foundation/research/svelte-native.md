# svelte-native: what do Svelte 5 and today's browsers provide with no runtime dependency, and what must we write?

Checked 2026-12-26 against Svelte 5.63.0, Chrome 159, Firefox 162 and Safari 27.3.

## Answer

- **Svelte's `Spring` can't take beUI's numbers.** Stiffness and damping are capped at 0 to 1, there is no mass ([source](https://unpkg.com/svelte@5.63.0/src/motion/spring.js)), and speed changes with screen refresh rate ([#10717](https://github.com/sveltejs/svelte/issues/10717), open). We write the spring solver.
- **Svelte's `transition:` and `animate:flip` can use that solver** as their [easing](https://svelte.dev/docs/svelte/transition), but reversing one midway [drops its velocity](https://unpkg.com/svelte@5.63.0/src/internal/client/dom/elements/transitions.js).
- **The CSS recipe for animating a dialog or popover closing works only in Chromium.** Safari 27 [disabled it](https://bugs.webkit.org/show_bug.cgi?id=311648) and Firefox has it [off by default](https://bugzilla.mozilla.org/show_bug.cgi?id=1882408).
- **Most other overlay behaviour is native but new.** `closedby` and `popover="hint"` reached Safari on [2026-12-14](https://webkit.org/blog/18661/webkit-features-for-safari-27-3/).
- **Hand-written for cross-browser use:** hover triggers, arrow-key navigation, comboboxes, calendars, carousel controls, scroll lock and gliding indicators (table below).
- **Colour functions, `light-dark()`, cascade layers and container queries** are [widely available](https://unpkg.com/web-features@3.51.0/data.json).

## Details for the spec

Dates come from web-features 3.51.0 (2026-12-17). *Newly* gives the day the last major browser added the feature. *Widely* gives the day it had been in all of them for 30 months. *Limited* means at least one lacks it. Unlinked browser caveats come from [browser-compat-data 8.1.14](https://unpkg.com/@mdn/browser-compat-data@8.1.14/data.json).

| Behaviour | Platform or Svelte feature | Status and date | What we still have to write |
|---|---|---|---|
| **Motion** | | | |
| Press, hover and swap springs | [`linear()`](https://webstatus.dev/features/linear-easing) generated from a solved spring | Widely, 2026-06-11. Safari 27.3 runs it on the main thread; only [Technology Preview](https://webkit.org/blog/18684/threaded-animations-in-safari-27-3/) lifts that | The generator: 21 to 25 points, about 0.3 kB per beUI preset (my arithmetic). `SPRING_MORPH` is given as duration and bounce, so it needs converting first (`src/beui/lib/ease.ts`). An interrupted CSS spring [loses its momentum](https://www.joshwcomeau.com/animation/linear-timing-function/) |
| Springs for drags and interrupted moves | [`Spring`](https://svelte.dev/docs/svelte/svelte-motion), since 5.8 | Keeps velocity when the target changes, but can't read or set it. One example settles in 950 ms at 60 Hz and 492 ms at 120 Hz; the [fix](https://github.com/sveltejs/svelte/pull/19704) was unmerged on 2026-12-15 | A spring with stiffness, damping, mass and start velocity, plus pointer velocity. Converted beUI values fit `Spring` only at 60 Hz; at 120 Hz `SPRING_BOUNCE` loses its overshoot (my arithmetic) |
| Timed values | [`Tween`](https://svelte.dev/docs/svelte/svelte-motion#Tween), since 5.8 | Duration and easing, no velocity | Nothing |
| Enter and exit | `transition:`, `in:`, `out:` | 5.63.0 samples the easing into 60 keyframes a second and sets `inert` during exit ([source](https://unpkg.com/svelte@5.63.0/src/internal/client/dom/elements/transitions.js)) | Pass the solver in as `easing` and `duration` |
| List reorder | [`animate:flip`](https://svelte.dev/docs/svelte/animate) | Only on direct children of a keyed `{#each}` | Same easing |
| Gliding indicators, shared layout (`layoutId` in 29 of beUI's 223 motion files) | [`anchor()` transitions](https://webstatus.dev/features/anchor-positioning-animations), [view transitions](https://webstatus.dev/features/view-transitions), [`crossfade`](https://svelte.dev/docs/svelte/svelte-transition#crossfade) | Anchor transitions: limited, not in Firefox. View transitions: newly, 2025-10-14, but [one at a time and drawn over popovers](https://developer.chrome.com/docs/css-ui/view-transitions/element-scoped-view-transitions). The [per-element version](https://webstatus.dev/features/view-transitions-element-scoped) is Chromium only | A helper that measures before and after, then animates between them on our spring |
| First appearance | [`@starting-style`](https://webstatus.dev/features/starting-style) | Newly, 2024-08-06 | Nothing |
| Overlay closing | [`display` transitions](https://webstatus.dev/features/display-animation), [`overlay`](https://webstatus.dev/features/overlay) | Limited. Firefox has neither and [doesn't plan `overlay`](https://bugzilla.mozilla.org/show_bug.cgi?id=1882408#c16); Safari 27 excludes popovers and dialogs. [`transition-behavior`](https://webstatus.dev/features/transition-behavior) is still labelled newly, 2024-08-06 | Keep the element mounted until its exit ends. A dialog's close can [usually be intercepted](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/cancel_event); a popover's [can't](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/beforetoggle_event) |
| Height to `auto` | [`interpolate-size`](https://webstatus.dev/features/interpolate-size), [`calc-size()`](https://webstatus.dev/features/calc-size) | Limited: Chromium only; `interpolate-size` is in Safari preview | [Grid rows](https://webstatus.dev/features/grid-animation) from `0fr` to `1fr` (widely, 2025-04-27), or Svelte's `slide`, which measures |
| Reduced motion | [`prefersReducedMotion`](https://svelte.dev/docs/svelte/svelte-motion#prefersReducedMotion), since 5.7 | Media query widely, 2022-07-15 | A check in every scripted animation: CSS overrides [don't affect](https://svelte.dev/docs/svelte/transition#Accessibility) Svelte transitions. The value is [false on the server](https://unpkg.com/svelte@5.63.0/src/reactivity/index-server.js) |
| Adding behaviour to an element | [`{@attach}`](https://svelte.dev/docs/svelte/@attach) | Since 5.29; `use:` is [deprecated since 5.62](https://github.com/sveltejs/svelte/blob/main/packages/svelte/CHANGELOG.md) | Spread props, so a consumer's attachment reaches our element |
| **Overlays** | | | |
| Modal dialog | [`<dialog>`](https://webstatus.dev/features/dialog) with `showModal()` | Widely, 2024-09-14. Covers top layer, Esc, inert page and focus return | Open-state sync, because Svelte binds `open` [only on `<details>`](https://unpkg.com/svelte@5.63.0/src/compiler/phases/bindings.js). Call `close()` before unmounting: removal alone [doesn't return focus](https://html.spec.whatwg.org/multipage/interactive-elements.html) |
| Click outside | [`closedby`](https://webstatus.dev/features/dialog-closedby) | Newly, 2026-12-14. In Firefox, touches on the backdrop are [reported to reach the page behind](https://bugzilla.mozilla.org/show_bug.cgi?id=2022750) (bug still unconfirmed) | Fallback for Safari before 27.3 |
| Popovers and menus | [Popover API](https://webstatus.dev/features/popover) | Newly, 2025-01-27 | Open-state sync, menu roles and keys |
| Tooltips and hover cards | [`popover="hint"`](https://webstatus.dev/features/popover-hint), [`interestfor`](https://webstatus.dev/features/interest-invokers) | `hint`: newly, 2026-12-14; older browsers [treat it as `manual`](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using). `interestfor`: limited, Chromium only | Hover and focus triggers with delays |
| Placement and flipping | [Anchor positioning](https://webstatus.dev/features/anchor-positioning) | Core properties and flips: newly, 2026-01-13. Last keywords: 2026-12-08 | Arrow side and growth direction after a flip: CSS can detect a flip [only in Chromium](https://webstatus.dev/features/container-anchor-position-queries) |
| Open and close without script | [`command` and `commandfor`](https://webstatus.dev/features/invoker-commands) | Newly, 2025-12-12 | Nothing |
| Blocking the rest of the page | [`inert`](https://webstatus.dev/features/inert) | Widely, 2025-10-11 | Nothing |
| Scroll lock | No feature. Related: [`scrollbar-gutter`](https://webstatus.dev/features/scrollbar-gutter), [`overscroll-behavior`](https://webstatus.dev/features/overscroll-behavior) | Newly, 2024-12-11. Limited: Safari ignores it when nothing overflows | A counted lock with iOS handling. beUI's is 71 lines (`src/beui/lib/scroll-lock.ts`) |
| **Form controls** | | | |
| Select | [`appearance: base-select`](https://webstatus.dev/features/customizable-select) | Limited: Firefox has it behind a flag and [shows a normal select](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select). Svelte supports rich options [since 5.47](https://github.com/sveltejs/svelte/pull/17429) | Nothing if Firefox may look native, otherwise a listbox. No browser ships a styleable multi-select dropdown |
| Combobox and command palette | [`<datalist>`](https://webstatus.dev/features/datalist) | Limited: not in Firefox Android. Its popup [can't be styled](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Advanced_form_styling) | Filtering, listbox, typeahead |
| Checkbox, radio, switch | [`accent-color`](https://webstatus.dev/features/accent-color) | Limited only by a contrast problem in Chrome Android | An animated look over the native input |
| Growing textarea | [`field-sizing`](https://webstatus.dev/features/field-sizing) | Newly, 2026-06-16 | Nothing |
| Date picker | [`<input type="date">`](https://webstatus.dev/features/input-date-time) | Widely, 2024-04-05. The calendar popup [can't be styled](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Advanced_form_styling) | Calendar grid and ranges. [`Temporal`](https://webstatus.dev/features/temporal) (newly, 2026-12-14) covers date maths |
| Validation and form data | [Constraint validation](https://webstatus.dev/features/constraint-validation), [`:user-invalid`](https://webstatus.dev/features/user-pseudos) | Widely, 2021-06-11 and 2026-05-02 | Error text, and hidden inputs for custom widgets. [`ElementInternals`](https://webstatus.dev/features/form-associated-custom-elements) serves custom elements only |
| **Disclosure and lists** | | | |
| Accordion | [`<details name>`](https://webstatus.dev/features/details-name), [`::details-content`](https://webstatus.dev/features/details-content) | Newly, 2024-09-03 and 2025-09-16 | Height motion, and closing motion in Firefox, which can't transition `content-visibility` |
| Arrow keys in tabs, menus, toolbars | [`focusgroup`](https://webstatus.dev/features/focusgroup) | Limited: Chromium only, since version 150 | Roving focus and typeahead. Selection is [always ours](https://open-ui.org/components/scoped-focusgroup.explainer/) |
| Carousel | [Scroll snap](https://webstatus.dev/features/scroll-snap), [`scrollend`](https://webstatus.dev/features/scrollend), [`::scroll-button`](https://webstatus.dev/features/scroll-buttons), [`::scroll-marker`](https://webstatus.dev/features/scroll-markers) | Snap: widely, 2022-07-15. `scrollend`: newly, 2025-12-12. Buttons and markers: limited, Chromium only | Buttons, dots, current-slide tracking |
| Size-aware components | [Container queries](https://webstatus.dev/features/container-queries), [style queries](https://webstatus.dev/features/container-style-queries) | Widely, 2025-08-14. Newly, 2026-05-19 | Nothing |
| **Styling** | | | |
| Colour tokens | [`oklch()`](https://webstatus.dev/features/oklab), [`color-mix()`](https://webstatus.dev/features/color-mix) | Widely, 2025-11-09 | Nothing |
| Light and dark | [`light-dark()`](https://webstatus.dev/features/light-dark) | Widely, 2026-11-13 | Remembering the user's choice |
| Overridable CSS | [Cascade layers](https://webstatus.dev/features/cascade-layers) | Widely, 2024-09-14 | Nothing |
| Animatable tokens | [`@property`](https://webstatus.dev/features/registered-custom-properties) | Newly, 2024-07-09 | Nothing |

Packaging and styling facts:

- **Package layout:** [`@sveltejs/package` 4](https://svelte.dev/docs/kit/packaging) (2026-12-22) writes `dist/src` and `dist/types`; `exports` uses the `types` and `svelte` conditions. The official [library template](https://github.com/sveltejs/cli/blob/main/packages/sv/src/create/templates/library/package.json) lists `svelte` as a peer dependency but still has version 3 paths.
- **Components ship uncompiled** and preprocessors no longer run, so their CSS must be plain. Our newest Svelte feature sets the minimum peer version: `$props.id()` needs 5.20, `{@attach}` 5.29, `onAnimationFrame` 5.62.
- **Overrides:** scoping adds [one class of specificity](https://svelte.dev/docs/svelte/scoped-styles) to each selector. Rules in `@layer` [lose to unlayered CSS](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer), and Svelte [supports layers in components](https://github.com/sveltejs/svelte/tree/main/packages/svelte/tests/css/samples/at-layer).
- **Usual theming surface:** global tokens and per-component properties ([Web Awesome](https://webawesome.com/docs/customizing/) 3.16), plus `class` and `data-state` ([Bits UI](https://bits-ui.com/docs/styling) 2.24). Passing `--x` to a Svelte component [adds a wrapper element](https://svelte.dev/docs/svelte/custom-properties).
- **Server rendering:** [`$props.id()`](https://svelte.dev/docs/svelte/$props) matches on server and client. Transitions [don't play on hydration](https://svelte.dev/docs/svelte/svelte#hydrate) by default. A server-rendered `<dialog open>` [isn't modal](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).

## Not found

- Any native combobox, typeahead or toast (searched web-features 3.51.0).
- A date for Firefox shipping `display` transitions, customizable select or `focusgroup` (Bugzilla, webstatus.dev).
- Browser behaviour: not tried. Exit motion, hydration and spring timing come from documentation, source and arithmetic.
- Context7 wasn't available, and web search hit its rate limit early.

## Questions for the user

1. Which browsers must work: only the latest versions, or ones up to about three years old?
2. May the select look native in Firefox, or must it look the same everywhere?
3. Must components work before JavaScript loads?
