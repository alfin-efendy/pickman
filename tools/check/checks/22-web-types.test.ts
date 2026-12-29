import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { ROOT, removeSandboxes, runCheck, said, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import { fromSvelteCheck, fromTsc } from "./22-web-types"

afterEach(removeSandboxes)

const place = (write: Record<string, string> = {}) =>
  sandbox({
    checks: ["22-web-types.ts"],
    // The generator reads the accent rule from the Svelte package, so the types need it.
    files: ["web/svelte/src/behavior/accent.ts"],
    write,
    git: true,
  })

/** A Svelte component that gives a number the value a test writes. */
const component = (value: string) =>
  ['<script lang="ts">', `  const many: number = ${value}`, "</script>", "", "<p>{many}</p>", ""].join("\n")

/** A file that nobody added to git, in a copy that stands already. */
function loose(where: string, path: string, text: string): void {
  const file = join(where, ...path.split("/"))
  mkdirSync(join(file, ".."), { recursive: true })
  writeFileSync(file, text)
}

describe("the check for the types of the web", () => {
  test(
    "passes while every file holds its types",
    () => {
      const ran = runCheck(place(), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "a type error in a TypeScript file fails the check and names the file and the error",
    () => {
      const ran = runCheck(
        place({ "web/svelte/src/behavior/crooked.ts": "export const many: number = 'two'\n" }),
        "web",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("web/svelte/src/behavior/crooked.ts")
      expect(ran.text).toContain("not assignable")
    },
    SLOW,
  )

  test(
    "a type error in a Svelte component fails the check and names the component",
    () => {
      const ran = runCheck(place({ "web/svelte/src/trial/Trial.svelte": component("'two'") }), "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("Trial.svelte")
    },
    SLOW,
  )

  test(
    "a well-typed Svelte component passes",
    () => {
      const ran = runCheck(place({ "web/svelte/src/trial/Trial.svelte": component("2") }), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "type errors in files that git does not track are notes that name the files",
    () => {
      const where = place()
      loose(where, "web/loose.ts", "export const many: number = 'two'\n")
      loose(where, "web/svelte/src/trial/Loose.svelte", component("'two'"))
      const ran = runCheck(where, "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toMatch(/note {2}web\/loose\.ts.*git does not track.*not assignable/)
      expect(ran.text).toMatch(/note {2}web\/svelte\/src\/trial\/Loose\.svelte.*git does not track/)
    },
    SLOW,
  )

  test(
    "a type error in a tracked file stays a failure beside one that git does not track",
    () => {
      const where = place({ "web/svelte/src/behavior/crooked.ts": "export const many: number = 'two'\n" })
      loose(where, "web/loose.ts", "export const many: number = 'two'\n")
      const ran = runCheck(where, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/^ {4}web\/svelte\/src\/behavior\/crooked\.ts:1:14: /m)
      expect(ran.text).toMatch(/note {2}web\/loose\.ts/)
    },
    SLOW,
  )

  test(
    "an error of no file stays a failure, also beside one in a file that git does not track",
    () => {
      const settings = JSON.parse(readFileSync(join(ROOT, "tsconfig.json"), "utf8")) as {
        compilerOptions: { types: string[] }
      }
      settings.compilerOptions.types.push("types-nobody-has")
      const where = place({ "tsconfig.json": `${JSON.stringify(settings, null, 2)}\n` })
      loose(where, "web/loose.ts", "export const many: number = 'two'\n")
      const ran = runCheck(where, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/^ {4}tsc: .*types-nobody-has/m)
    },
    SLOW,
  )
})

describe("what tsc and svelte-check write", () => {
  const loose = {
    file: "web/loose.ts",
    at: "1:14",
    reason: "Type 'string' is not assignable to type 'number'.",
  }

  test("tsc is read as Linux and as Windows write it", () => {
    for (const path of ["web/svelte/loose.ts", "web\\svelte\\loose.ts"]) {
      const read = fromTsc(said(2, `${path}(1,14): error TS2322: ${loose.reason}\n`))
      expect(read).toEqual({ findings: [{ ...loose, file: "web/svelte/loose.ts" }], failures: [] })
    }
  })

  test("a tsc that breaks down after its findings stays a failure", () => {
    const text = `web/loose.ts(1,14): error TS2322: ${loose.reason}\n  because of that\npanic: runtime error\n`
    const read = fromTsc(said(2, text))
    expect(read.findings).toEqual([loose])
    expect(read.failures.map((failure) => failure.place)).toEqual(["tsc"])
    expect(read.failures[0]?.reason).toContain("panic: runtime error")
  })

  const start = '1798302204280 START "/home/somebody/pickman"'
  const finding = `1798302204282 ERROR "web/loose.ts" 1:14 "${loose.reason}"`

  test("svelte-check is read as Linux writes it", () => {
    const text = `${start}\n${finding}\n1798302204284 COMPLETED 389 FILES 1 ERRORS 0 WARNINGS 1 FILES_WITH_PROBLEMS\n`
    expect(fromSvelteCheck(said(1, text))).toMatchObject({ findings: [loose], failures: [] })
  })

  test("a svelte-check that breaks down after its findings stays a failure", () => {
    const read = fromSvelteCheck(said(1, `${start}\n${finding}\n1798302204284 FAILURE "it went away"\n`))
    expect(read.findings).toEqual([loose])
    expect(read.failures.map((failure) => failure.place)).toEqual(["svelte-check"])
    expect(read.failures[0]?.reason).toContain("it went away")
  })
})
