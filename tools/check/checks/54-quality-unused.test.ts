// The gate for unused TypeScript and Svelte, in copies of the repository. A copy keeps the tests,
// because what only a test uses is used.

import { afterEach, describe, expect, test } from "bun:test"
import { appendFileSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, ROOT, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import { readVersions } from "../versions"
import { run } from "./54-quality-unused"

afterEach(removeSandboxes)

function copy(write: Record<string, string> = {}, options: { modules?: boolean } = {}): string {
  return sandbox({
    folders: ["web", "design", ".github"],
    files: [".gitattributes", ".gitignore", "knip.ts", ".knip-suppressions.json"],
    write,
    git: true,
    tests: true,
    ...options,
  })
}

const check = (place: string) => run({ root: place, versions: readVersions(place) })

const clean = { failures: [], notes: [] }

const append = (place: string, file: string, text: string) => appendFileSync(join(place, file), text)

const replace = (place: string, file: string, from: string, to: string) => {
  const source = readFileSync(join(place, file), "utf8")
  expect(source).toContain(from)
  writeFileSync(join(place, file), source.replace(from, to))
}

/** What the check says of a copy with one fault in it: the places and what stands there. */
function said(fault: (place: string) => void): string[] {
  const place = copy()
  fault(place)
  return check(place).failures.map((failure) => `${failure.place} ${failure.reason}`)
}

describe("something new that nothing uses fails, and is named", () => {
  const FAULTS: [string, (place: string) => void, RegExp][] = [
    [
      "an export",
      (place) => append(place, "tools/check/tool.ts", "export const nobodyTakes = 1\n"),
      /^tools\/check\/tool\.ts:\d+ .*export nobodyTakes/,
    ],
    [
      "a type",
      (place) => append(place, "tools/check/tool.ts", "export type NobodyReads = number\n"),
      /^tools\/check\/tool\.ts:\d+ .*type NobodyReads/,
    ],
    [
      "a file",
      (place) => {
        writeFileSync(join(place, "tools/check/nobody.ts"), "export const alone = 1\n")
        Bun.spawnSync(["git", "add", "tools/check/nobody.ts"], { cwd: place })
      },
      /^tools\/check\/nobody\.ts .*file/,
    ],
    [
      "a dependency",
      (place) =>
        replace(
          place,
          "package.json",
          '"devDependencies": {',
          '"devDependencies": {\n    "left-pad": "1.3.0",',
        ),
      /^package\.json:\d+ .*dependency left-pad/,
    ],
    [
      "an export of a component of Svelte that only its package reads",
      (place) =>
        replace(
          place,
          "web/svelte/src/shared/exchange.svelte",
          '<script lang="ts" module>',
          '<script lang="ts" module>\n  export const nobodyTakes = 1\n',
        ),
      /^web\/svelte\/src\/shared\/exchange\.svelte:2 .*export nobodyTakes/,
    ],
    [
      // Its `set` and `current` are reached through the instance, and no other name of it is.
      "an export beside one that is reached through a component",
      (place) =>
        replace(
          place,
          "web/gallery/src/mounted.svelte",
          "export function current",
          "export function nobodyTakes() {}\n\n  export function current",
        ),
      /^web\/gallery\/src\/mounted\.svelte:\d+ .*export nobodyTakes/,
    ],
  ]

  for (const [what, fault, named] of FAULTS) {
    test(
      what,
      () => {
        const failures = said(fault)
        expect(failures).toHaveLength(1)
        expect(failures[0]).toMatch(named)
      },
      SLOW,
    )
  }

  test(
    "an export in each script of a component whose module script comes last, at its own line",
    () => {
      const component = [
        "<script>",
        '  import { first } from "./only-first"',
        "  first()",
        "  export const nobodyCalls = 1",
        "</script>",
        "",
        "<p>trial</p>",
        "",
        "<script module>",
        '  import { second } from "./only-second"',
        "  second()",
        "  export const nobodyTakes = 1",
        "</script>",
        "",
      ].join("\n")
      // The gallery finds every component below its `components` by its folder, so this one stands beside it.
      const folder = "web/gallery/src"
      const place = copy({
        [`${folder}/components/trial/example.svelte`]:
          '<script>\n  import Inner from "../../inner.svelte"\n</script>\n\n<Inner />\n',
        [`${folder}/inner.svelte`]: component,
        [`${folder}/only-first.ts`]: "export const first = () => 1\n",
        [`${folder}/only-second.ts`]: "export const second = () => 2\n",
      })
      const named = check(place).failures.map(
        (failure) => `${failure.place} ${/export \w+/.exec(failure.reason)?.[0]}`,
      )
      expect(named.sort()).toEqual([
        `${folder}/inner.svelte:12 export nobodyTakes`,
        `${folder}/inner.svelte:4 export nobodyCalls`,
      ])
    },
    SLOW,
  )

  test(
    "and turns `bun run check` red",
    () => {
      const place = copy()
      append(place, "tools/check/tool.ts", "export const nobodyTakes = 1\n")
      const ran = runCheck(place, "--only", "54-quality-unused")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("failed  54-quality-unused.ts")
      expect(ran.text).toContain("nobodyTakes")
    },
    SLOW,
  )
})

describe("what passes", () => {
  test(
    "the repository as it is",
    () => {
      expect(check(copy())).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a file that git does not track, which is a note",
    () => {
      const place = copy()
      writeFileSync(join(place, "tools/scratch.ts"), "export const alone = 1\n")
      const { failures, notes } = check(place)
      expect(failures).toEqual([])
      expect(notes).toHaveLength(1)
      expect(notes[0]).toStartWith(
        "tools/scratch.ts, in a file that git does not track: the file is used by nothing.",
      )
    },
    SLOW,
  )

  test(
    "a module that only a script with `>` in its tag imports",
    () => {
      const file = "web/svelte/src/shared/exchange.svelte"
      const source = readFileSync(join(ROOT, file), "utf8")
      const changed = source
        .replace('generics="T">', 'generics="T extends Record<string, unknown>">')
        .replace(/^ {2}import \{ untrack.*$/m, (line) => `${line}\n  import { helper } from "./only-here"`)
      expect(changed).toContain('unknown>">')
      expect(changed).toContain('from "./only-here"')
      const place = copy({
        [file]: changed,
        "web/svelte/src/shared/only-here.ts": "export const helper = 1\n",
      })
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a module that only a component with a byte order mark imports",
    () => {
      const script = '<script>import { helper } from "./only-here"; helper()</script>\n'
      const place = copy({
        "web/gallery/src/components/trial/example.svelte": `\uFEFF${script}`,
        "web/gallery/src/components/trial/only-here.ts": "export const helper = () => 1\n",
      })
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a file that is found by its folder",
    () => {
      const module = 'export const part = "design"\nexport const run = () => 1\n'
      const place = copy({
        "tools/check/checks/59-trial.ts": module,
        "tools/commands/trial.ts": module,
        "tools/gallery/trial.ts": module,
        "tools/pictures/trial-platform.ts": module,
        "tools/generate/writers/trial.ts": module,
        "tools/generate/rules/trial.ts": module,
        "web/gallery/src/pages/trial/index.ts": "export default []\n",
        "web/gallery/src/components/trial/example.svelte": "<p>trial</p>\n",
      })
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a generated file, also that of a component to come",
    () => {
      const unused = "export const nobodyTakes = 1\nexport type NobodyReads = number\n"
      const place = copy({ "web/svelte/src/trial/look.ts": unused })
      for (const file of ["button/look.ts", "tokens/values.ts", "tokens/icons.ts", "behavior/words.ts"]) {
        append(place, `web/svelte/src/${file}`, unused)
      }
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "an export of a component that no gallery page uses",
    () => {
      const place = copy()
      append(place, "web/svelte/src/button/index.ts", "export const nobodyTakes = 1\n")
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a recorded export that is taken away",
    () => {
      const place = copy()
      replace(place, "tools/check/run.ts", "export const REPOSITORY_ROOT", "const REPOSITORY_ROOT")
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )
})

describe("a check that cannot look", () => {
  test(
    "fails without knip, and names the command that installs it",
    () => {
      const { failures } = check(copy({}, { modules: false }))
      expect(failures).toEqual([
        { place: "node_modules/knip", reason: "knip is not installed. Run `bun install`." },
      ])
    },
    SLOW,
  )

  test(
    "fails for a configuration that cannot be read",
    () => {
      const place = copy()
      rmSync(join(place, "knip.ts"))
      writeFileSync(join(place, "knip.ts"), "export default {\n")
      const { failures } = check(place)
      expect(failures).toHaveLength(1)
      expect(failures[0]!.reason).toContain("knip ended with 2")
    },
    SLOW,
  )

  test(
    "fails for a component that Svelte cannot read, and names it",
    () => {
      const file = "web/gallery/src/components/trial/example.svelte"
      const { failures } = check(copy({ [file]: "{#if true}\n  <p>trial</p>\n" }))
      expect(failures).toHaveLength(1)
      expect(failures[0]!.reason).toContain("knip ended with 2")
      expect(failures[0]!.reason).toContain(file)
    },
    SLOW,
  )
})
