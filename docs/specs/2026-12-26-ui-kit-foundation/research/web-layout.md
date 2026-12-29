# web-layout: how do shadcn/ui and UI SDK lay out their repositories, and what should pickman's web side take?

Read on 2026-12-26 in the local clones the user named: shadcn-ui 7d685c2bd (2026-12-25, MIT) and ui-sdk 4f2cdaf3 (vercel-labs/ui, 2026-12-26, Apache-2.0, packages at 0.1.0-beta.26).

## What they are

- **ui-sdk**: behaviour without looks. `packages/core` holds everything that decides (keyboard, focus, selection, popups, dismissal) with no runtime dependencies; `packages/svelte`, `react`, `vue`, `solid`, `web` and `angular` only render it. It is the closest example of one behaviour on several platforms, all of them in the browser.
- **shadcn-ui**: looks on top of somebody's behaviour. `apps/v4/registry/bases/{base,radix,aria,ui-sdk}` hold the structure, `registry/styles/style-*.css` the look, one CSS file per style; a build crosses them. `packages/react` is new: its own unstyled parts (Message Scroller, Questionnaire).

pickman reads both and depends on neither (decision 2). Code adapted from ui-sdk would need its Apache-2.0 notice, from shadcn its MIT notice.

## What is worth taking, with its source

| Practice | Source |
|---|---|
| Layers that import downward only (kernel, platform, jobs, components, page), checked by a lint rule, exceptions listed with a reason | ui-sdk `contributing/architecture.md`, `import-layers` in `scripts/check-code.mjs` |
| Decisions are pure functions with plain inputs, unit tested without a browser; listeners and DOM writes call them | ui-sdk `contributing/code.md` |
| One folder per component, one `.svelte` file per part, one import path per component | ui-sdk `packages/svelte/src/dialog/`, `exports` in its `package.json` |
| One check that fails when a component misses a test, a fixture or a page on one platform; an exemption needs a reason, and an exemption for something that exists fails too | ui-sdk `scripts/check-coverage.mjs`, `tests/coverage-exemptions.json` |
| The labels, items and order a component is tested with live in one file that every framework's fixture reads | ui-sdk `tests/fixtures/tabs.ts` |
| All packages always at the same version | ui-sdk `contributing/releasing.md` |
| Freshly published npm packages are not installed: 48 hours at shadcn, 24 at ui-sdk | both `pnpm-workspace.yaml` |
| A size budget per component | ui-sdk `size-budget.json`, `scripts/size.mjs` |
| One popup mechanism under every overlay; a copy in a component drifts | ui-sdk `architecture.md`, "Popups" |

## What to leave

- `definePrimitive` and the adapters: they exist to render one definition in six web frameworks. pickman has one web framework, and Dart and Rust cannot run it.
- shadcn's registry, CLI and generated combinations: for copied source. pickman ships packages (decision 3).
- pnpm, turbo, changesets, Node (decision 1).

## Tried here on Bun 1.5.0

- `workspaces.catalog` with `"svelte": "catalog:"`: works, the version is written once.
- `[install] minimumReleaseAge` in `bunfig.toml` really holds packages back: with 14 days it chose svelte 5.60.2 (4 December) over 5.63.0 (20 December).
- Workspace packages see only what they declare: `svelte` was in the package's own `node_modules`, not at the root.

## Svelte facts for the spec

- From Svelte's changelog: `$props.id()` 5.20, attachments 5.29, `fromAction` 5.32, `createContext` 5.40, `use:` deprecated in favour of attachments 5.62. ui-sdk declares `svelte >=5.33` as its peer; its history does not say why.
- From ui-sdk's notes for its Svelte adapter (`.agents/experts/svelte/knowledge.md`), not tried here:
  - Handlers belong on the component. One written on an element inside a `render` snippet runs after the built-in one and cannot cancel it.
  - A module-level `$state` is shared between requests on the server: theme state must live in context.
  - An element with an outro stays bound, visible and `inert` until the outro ends.
  - A component cannot tell "bound to `undefined`" from "not bound" by the value alone.

## Traps to turn into requirements of wave 1 (from ui-sdk `contributing/pitfalls.md`, not tried here)

- iOS VoiceOver ignores `aria-activedescendant`, and NVDA stops echoing typed characters once it is set: a list needs real focus in the first case, and a text field sets it only after an arrow key.
- Safari does not focus a button on click and skips buttons on Tab.
- `popover` in server-rendered markup hides content that should be open until JavaScript runs.
- Content hidden with `visibility: hidden` while it is being placed cannot take focus.
- Firefox and Safari click a control twice when it sits inside its `<label>`.
- A popup that is animating out must be inert, and a modal one still swallows the press on its backdrop.
- Scroll lock and `inert` are counted, and restore only what they changed. Never `body { position: fixed }`.

## For later parts

- Names of props and callbacks: `contributing/api-guide.md`, section 1. Read it before the component contract (part D).
- State shows up as `data-open`, `data-closed` and so on, never `data-state`.
- Leak check: open and close 200 times, then listeners, frames and detached elements must be back where they were.

## Not checked

- Whether ui-sdk's claims about browsers and screen readers hold today; shadcn's templates and `packages/registry`.
