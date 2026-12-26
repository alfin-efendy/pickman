import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { ROOT, removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const MANIFEST = "web/svelte/package.json"

/** The Svelte package with its real manifest and the files a test writes, by their path in src/. */
const kit = (files: Record<string, string>, more: Record<string, string> = {}) =>
  sandbox({
    checks: ["25-web-layers.ts"],
    files: [MANIFEST],
    write: {
      ...Object.fromEntries(Object.entries(files).map(([path, text]) => [`web/svelte/src/${path}`, text])),
      ...more,
    },
    git: true,
  })

const passes = (place: string) => {
  const ran = runCheck(place, "web")
  expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
}

/** Fails with these failures and no other. */
const failsWith = (place: string, ...lines: string[]) => {
  const ran = runCheck(place, "web")
  expect(ran.code).toBe(1)
  for (const line of lines) expect(ran.text).toContain(line)
  expect(ran.text).toContain(`${lines.length} failure${lines.length === 1 ? "" : "s"} in`)
}

/** The manifest of the package with other fields. */
const manifestWith = (fields: Record<string, unknown>) => ({
  [MANIFEST]: JSON.stringify({ ...JSON.parse(readFileSync(join(ROOT, MANIFEST), "utf8")), ...fields }),
})

const script = (...lines: string[]) =>
  ['<script lang="ts">', ...lines.map((line) => `  ${line}`), "</script>", ""].join("\n")

describe("the layers of the Svelte package", () => {
  test(
    "a file in tokens that imports from behavior fails the check, with the file and the import",
    () => {
      failsWith(
        kit({
          "tokens/icons.ts":
            'import { fold } from "../behavior/letters"\n\nexport const icon = fold("Eye")\n',
          "behavior/letters.ts": "export const fold = (text: string) => text.toLowerCase()\n",
        }),
        "web/svelte/src/tokens/icons.ts:1: imports `../behavior/letters`: values must not depend on behaviour",
      )
    },
    SLOW,
  )

  test(
    "a file in behavior that imports from a component fails the check, also when it takes only a type",
    () => {
      failsWith(
        kit({
          "behavior/group.ts":
            '// Moves.\nimport type { Entry } from "../tabs"\n\nexport type Group = Entry[]\n',
          "tabs/index.ts": "export type Entry = string\n",
        }),
        "web/svelte/src/behavior/group.ts:2: imports `../tabs`: behaviour must not depend on a component",
      )
    },
    SLOW,
  )

  test(
    "behavior may import neither theme, nor shared, nor the package by its own name",
    () => {
      failsWith(
        kit({
          "behavior/a.ts": 'export * from "../theme/context"\n',
          "behavior/b.ts": 'export const later = () => import("../shared/press")\n',
          "behavior/c.svelte.ts": 'import "@pickman/svelte/button"\n',
        }),
        "web/svelte/src/behavior/a.ts:1: imports `../theme/context`",
        "web/svelte/src/behavior/b.ts:1: imports `../shared/press`",
        "web/svelte/src/behavior/c.svelte.ts:1: imports `@pickman/svelte/button`",
      )
    },
    SLOW,
  )

  test(
    "a stylesheet in tokens that imports one of a component fails the check",
    () => {
      failsWith(
        kit({ "tokens/all.css": '@import "./tokens.css";\n@import "../button/look.css";\n' }),
        "web/svelte/src/tokens/all.css:2: imports `../button/look.css`: values must not depend on a component",
      )
    },
    SLOW,
  )

  test(
    "imports from a later layer to an earlier one pass, and so does svelte itself",
    () => {
      passes(
        kit({
          "tokens/icons.ts": "export const icons = {}\n",
          "behavior/words.ts": 'import { icons } from "../tokens/icons"\n\nexport const words = icons\n',
          "button/Button.svelte": script(
            'import { onMount } from "svelte"',
            'import { words } from "../behavior/words"',
            'import { icons } from "../tokens/icons"',
            "onMount(() => console.log(words, icons))",
          ),
        }),
      )
    },
    SLOW,
  )

  test(
    "a test file may import from every layer, and from every tool",
    () => {
      const text =
        'import { test } from "bun:test"\nimport "../button"\nimport "../../../../design/words.json"\n'
      passes(kit({ "tokens/icons.test.ts": text, "behavior/words.spec.ts": text }))
    },
    SLOW,
  )
})

describe("circles of Svelte components", () => {
  test(
    "a circle of three components fails the check and is named, once",
    () => {
      failsWith(
        kit({
          "button/Button.svelte": script('import Tooltip from "../tooltip/Tooltip.svelte"'),
          "tooltip/Tooltip.svelte": script('import { cutText } from "../shared/cut-text"'),
          "shared/cut-text.ts": 'import { Button } from "../button"\n\nexport const cutText = Button\n',
        }),
        "a circle of components: button → tooltip → shared/cut-text → button",
      )
    },
    SLOW,
  )

  test(
    "two components that import each other fail the check",
    () => {
      failsWith(
        kit({
          "theme/Theme.svelte": script('import { label } from "../label"'),
          "label/index.ts": 'export { theme as label } from "../theme"\n',
        }),
        "a circle of components: label → theme → label",
      )
    },
    SLOW,
  )

  test(
    "the chain button, shared/cut-text, tooltip and shared/panel-stack passes",
    () => {
      passes(
        kit({
          "button/Button.svelte": script('import { cutText } from "../shared/cut-text"'),
          "shared/cut-text.ts": 'export { default as cutText } from "../tooltip/Tooltip.svelte"\n',
          "tooltip/Tooltip.svelte": script('import { panelStack } from "../shared/panel-stack.svelte"'),
          "shared/panel-stack.svelte.ts": "export const panelStack = []\n",
        }),
      )
    },
    SLOW,
  )
})

describe("what the Svelte package pulls into an application", () => {
  test(
    "a dependency fails the check, with the package and the dependency",
    () => {
      failsWith(
        kit({}, manifestWith({ dependencies: { clsx: "2.1.1" } })),
        "web/svelte/package.json: @pickman/svelte depends on `clsx`",
      )
    },
    SLOW,
  )

  test(
    "a second peer, an optional dependency and svelte as a dependency of its own fail as well",
    () => {
      failsWith(
        kit(
          {},
          manifestWith({
            dependencies: { svelte: "5.46.4" },
            optionalDependencies: { bits: "1.0.0" },
            peerDependencies: { svelte: "^5.46.4", kit: "2.0.0" },
          }),
        ),
        "@pickman/svelte depends on `svelte`",
        "@pickman/svelte depends on `bits`",
        "@pickman/svelte depends on `kit`",
      )
    },
    SLOW,
  )

  test(
    "an import of a package that the manifest does not name, or of a file outside the package, fails",
    () => {
      failsWith(
        kit({
          "button/index.ts": 'import { clsx } from "clsx"\nimport "../../../gallery/src/main"\n\nclsx()\n',
        }),
        "web/svelte/src/button/index.ts:1: imports `clsx`",
        "web/svelte/src/button/index.ts:2: imports `../../../gallery/src/main`",
      )
    },
    SLOW,
  )

  test(
    "a development tool in the manifest passes, and so does whatever the gallery uses",
    () => {
      passes(
        kit(
          {},
          {
            ...manifestWith({ devDependencies: { vite: "8.4.6" } }),
            "web/gallery/package.json":
              '{ "name": "@pickman/gallery", "dependencies": { "clsx": "2.1.1" } }\n',
            "web/gallery/src/main.ts": 'import "clsx"\n',
          },
        ),
      )
    },
    SLOW,
  )
})
