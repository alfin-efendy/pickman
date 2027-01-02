// The gate for the lint and the complexity of TypeScript, in copies of the repository. Each holds the
// tools of this one, and the files that a test writes beside them.

import { afterAll, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import type { Ran } from "../sandbox"
import { SLOW } from "../slow"

afterAll(removeSandboxes)

/** A function with this cyclomatic complexity: one, and one for each `if`. */
const complex = (name: string, complexity: number, mark = "") =>
  [
    `${mark}export function ${name}(value: number) {`,
    ...Array.from({ length: complexity - 1 }, (_, at) => `  if (value === ${at}) return ${at}`),
    "  return value",
    "}",
    "",
  ].join("\n")

const copy = (write: Record<string, string>) =>
  sandbox({
    checks: ["51-quality-typescript.ts"],
    files: [".gitattributes"],
    write,
    git: true,
    modules: false,
  })

let ran: Ran | undefined
/** One run over one copy, which every test reads. */
const check = () =>
  (ran ??= runCheck(
    copy({
      "tools/trial/complex.ts": [
        complex("tooMuch", 21),
        complex("justAllowed", 20),
        complex("accepted", 21, "// It would do harm to split it.\n// eslint-disable-next-line complexity\n"),
      ].join("\n"),
      "web/gallery/src/trial.ts": complex("inTheGallery", 21),
      "tools/trial/any.ts": "export const loose: any = 1\n",
      "tools/trial/idle.ts": "// eslint-disable-next-line no-debugger\nexport const idle = 1\n",
      "tools/trial/broken.ts": "export const = \n",
      "tools/trial/test/any.ts": "export const inATest: any = 1\n",
      "tools/trial/long.test.ts": complex("inATest", 21),
      // What .gitattributes marks as generated.
      "web/svelte/src/trial/look.ts": `export const made: any = 1\n${complex("generated", 21)}`,
    }),
    "quality",
  ))

describe("the gate for the complexity of TypeScript", () => {
  test(
    "a function of 21 in the product code fails the check, with its place and its name",
    () => {
      expect(check().code).toBe(1)
      expect(check().text).toContain("tools/trial/complex.ts:1: Function 'tooMuch' has a complexity of 21")
      expect(check().text).toContain(
        "web/gallery/src/trial.ts:1: Function 'inTheGallery' has a complexity of 21",
      )
    },
    SLOW,
  )

  test(
    "20, a marked function, a function of a test and a generated one pass",
    () => {
      expect(check().text.match(/has a complexity of/g)).toHaveLength(2)
    },
    SLOW,
  )
})

describe("the gate for the lint of TypeScript", () => {
  test(
    "a warning of a default rule fails the check and names the rule, also in a test",
    () => {
      for (const file of ["tools/trial/any.ts:1", "tools/trial/test/any.ts:1"]) {
        expect(check().text).toMatch(
          new RegExp(`${file}: Unexpected any\\..*@typescript-eslint/no-explicit-any`),
        )
      }
    },
    SLOW,
  )

  test(
    "a comment that switches off nothing fails the check",
    () => {
      expect(check().text).toMatch(/tools\/trial\/idle\.ts:1: Unused eslint-disable directive/)
    },
    SLOW,
  )

  test(
    "a file that cannot be read fails the check",
    () => {
      expect(check().text).toMatch(/tools\/trial\/broken\.ts:1: /)
    },
    SLOW,
  )

  test(
    "a generated file is not read",
    () => {
      expect(check().text).not.toContain("trial/look.ts")
    },
    SLOW,
  )
})

describe("the gate for TypeScript in a checkout without a finding", () => {
  test(
    "passes",
    () => {
      const ran = runCheck(copy({ "tools/trial/fine.ts": "export const fine = 1\n" }), "quality")
      expect(ran.text).not.toContain("failed")
      expect(ran.code).toBe(0)
    },
    SLOW,
  )
})
