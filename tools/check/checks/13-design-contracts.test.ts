import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runCheck, runIn, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const GENERATED = [
  "web/svelte/src/tokens/tokens.css",
  "flutter/pickman/lib/src/tokens/tokens.dart",
  "rust/crates/tokens/src/tokens.rs",
]

/** A copy with design/ and everything the check of the contracts and the generator read. */
const place = () =>
  sandbox({
    checks: ["13-design-contracts.ts"],
    folders: ["design"],
    files: ["web/svelte/src/behavior/accent.ts", ...GENERATED],
    // The reader uses no npm package, so a copy without node_modules has to do.
    modules: false,
  })

/** One text of a file in the copy, put in place of another. */
function change(where: string, path: string, from: string, to: string): void {
  const file = join(where, ...path.split("/"))
  const text = existsSync(file) ? readFileSync(file, "utf8") : ""
  expect({ path, holds: text.includes(from) }).toEqual({ path, holds: true })
  writeFileSync(file, text.replace(from, to))
}

const BUTTON = "design/components/button.json"
const BREAKS: [string, string, string, string, string[]][] = [
  ["the schema", BUTTON, '"use": "Starts an action."', '"use": 5', ["at use", "expected a text"]],
  [
    "a token",
    BUTTON,
    "{color.primary.fill}",
    "{color.primry.fill}",
    ["at parts.control.fill.variant.primary.state.rest", "color.primry.fill"],
  ],
  [
    "a reserved name",
    BUTTON,
    '"only": ["web"] }\n  },',
    '"only": ["egui"] }\n  },',
    ["at options.type", "Rust"],
  ],
  [
    "the contrast",
    BUTTON,
    '"outline": "{color.foreground}"',
    '"outline": "{color.outline}"',
    ["parts.label.color", "variant outline", "light"],
  ],
  [
    "a gallery file",
    "design/gallery/button.json",
    '"name": "secondary"',
    '"name": "primary"',
    ['example "primary"'],
  ],
]

describe("the check for the contracts", () => {
  test(
    "passes with the contracts and the examples of the repository",
    () => {
      const ran = runCheck(place(), "design")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("ok  13-design-contracts.ts")
    },
    SLOW,
  )

  for (const [what, path, from, to, said] of BREAKS) {
    test(
      `${what}: the check fails, the generator ends with the same line, and no file changes`,
      () => {
        const where = place()
        change(where, path, from, to)
        // The generator has something to write, and still writes nothing.
        change(
          where,
          "design/tokens/base.tokens.json",
          '"s32": { "$value": { "value": 32',
          '"s32": { "$value": { "value": 33',
        )
        const before = GENERATED.map((file) => readFileSync(join(where, file), "utf8"))

        const checked = runCheck(where, "design")
        expect(checked.code).toBe(1)
        const line = checked.text.split("\n").find((one) => one.trim().startsWith(path)) ?? checked.text
        for (const part of said) expect(line).toContain(part)

        const generated = runIn(where, ["bun", "run", "generate"])
        expect(generated.code).toBe(1)
        expect(generated.text).toContain(line.trim())
        expect(GENERATED.map((file) => readFileSync(join(where, file), "utf8"))).toEqual(before)
      },
      SLOW,
    )
  }
})
