# bun-without-node: can the Svelte side of the project run on Bun alone, with no Node.js?

Tried on 2026-12-26 on Windows 11 in a throwaway folder (deleted afterwards), with `node` and `npm` hidden from PATH.

## Answer

Yes for everything up to publishing. All four steps ran on Bun 1.5.0 with no Node on PATH:

| Step | Command | Result |
|---|---|---|
| Package the library | `svelte-package` | exit 0, wrote `dist/src` and `dist/types` |
| Type-check | `svelte-check` | exit 0 on correct code, exit 1 on a deliberate type error |
| Build a site | `vite build` | exit 0, plugin printed `bun 1.5.0` as the runtime |
| Browser test | `playwright test` with the installed Chrome | 1 passed, test process printed `bun 1.5.0` |

Versions: svelte 5.63.0, vite 8.4.6, @sveltejs/vite-plugin-svelte 7.4.0, @sveltejs/package 4.0.1, svelte-check 4.8.2, @sveltejs/ts-content-mapper 0.2.2, typescript 7.1.2, @playwright/test 1.66.1.

## Details for the spec

- `bunfig.toml` with `[run] bun = true` makes `bun run` use Bun for tools with a Node shebang, also on machines that have Node (https://github.com/oven-sh/bun/blob/main/docs/runtime/bunfig.mdx). Without it Bun hands such tools to Node when Node is on PATH.
- `@sveltejs/package` 4 asks for Node `^24.22.0 || >=26.9.0` (SvelteKit packaging docs). Bun 1.5.0 reports itself as Node 26.12.1, so it passes. An older Bun may not: pin the Bun version.
- `svelte-check` with TypeScript 7 needs `"contentMappers": [{ "package": "@sveltejs/ts-content-mapper" }]` in tsconfig and that package installed. It calls its TypeScript 7 support experimental.
- `svelte-package` 4 requires the `.svelte` extension, runs no preprocessor, and writes runtime files to `dist/src` and types to `dist/types`.
- Playwright documents `bunx --bun playwright test` in its release notes and skips its own transpiler under Bun.
- `svelte` must be declared as a peer dependency of the package: `svelte-package` warns when it is missing.

## The gap: publishing

- `bun publish` cannot generate provenance statements; asking for one is an error (https://bun.com/docs/pm/cli/publish).
- That page does not mention OIDC or npm trusted publishing. It supports a token through `NPM_CONFIG_TOKEN`.
- So a CI release is either `bun publish` with a stored token and no provenance, or npm in that one job.

## Not tried

- Vitest, Storybook, SvelteKit with prerendering, a real `bun publish`, Linux and macOS.
