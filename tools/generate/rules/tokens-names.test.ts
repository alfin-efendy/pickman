import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runIn, sandbox } from "../../check/sandbox"
import { SLOW } from "../../check/slow"
import { readTokens, type Token } from "../tokens"
import { refuse } from "./tokens-names"

afterEach(removeSandboxes)

const WRITTEN = [
  "web/svelte/src/tokens/tokens.css",
  "flutter/pickman/lib/src/tokens/tokens.dart",
  "rust/crates/tokens/src/tokens.rs",
  "DESIGN.md",
]

// A token file as JSON, which a test breaks at any depth.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tree = Record<string, any>

/** `bun run generate` in a copy whose token files a test changed, and which files it wrote to. */
function generateWith(change: (files: { base: Tree; light: Tree; dark: Tree }) => void) {
  const place = sandbox({
    folders: ["design"],
    files: ["web/svelte/src/behavior/accent.ts", ...WRITTEN],
    modules: false,
  })
  const file = (name: string) => join(place, "design", "tokens", `${name}.tokens.json`)
  const read = (name: string) => JSON.parse(readFileSync(file(name), "utf8")) as Tree
  const files = { base: read("base"), light: read("light"), dark: read("dark") }
  // A sound change beside the fault: a run that wrote anything would change every file.
  files.base["space"].s16.$value.value = 18
  change(files)
  for (const [name, tree] of Object.entries(files)) writeFileSync(file(name), JSON.stringify(tree, null, 2))

  const standing = () => WRITTEN.map((path) => readFileSync(join(place, path), "utf8"))
  const before = standing()
  const ran = runIn(place, ["bun", "run", "generate"])
  const after = standing()
  return { ...ran, changed: WRITTEN.filter((_, index) => before[index] !== after[index]) }
}

const px = { $value: { value: 5, unit: "px" } }

describe("bun run generate with an unsound name", () => {
  test(
    "writes every file when the names are sound, so an unchanged file below means a refusal",
    () => {
      const ran = generateWith(() => {})
      expect({ code: ran.code, changed: ran.changed }).toEqual({ code: 0, changed: WRITTEN })
    },
    SLOW,
  )

  test(
    "refuses a token that only light holds, and changes no file",
    () => {
      const ran = generateWith(({ light }) => {
        light["color"].cardStrong = light["color"].card
      })
      expect({ code: ran.code, changed: ran.changed }).toEqual({ code: 1, changed: [] })
      expect(ran.err).toContain("light and dark do not hold the same names: color.cardStrong")
    },
    SLOW,
  )

  test(
    "refuses a name outside the word list, and changes no file",
    () => {
      const ran = generateWith(({ base }) => {
        base["space"].banana = px
      })
      expect({ code: ran.code, changed: ran.changed }).toEqual({ code: 1, changed: [] })
      expect(ran.err).toContain('space.banana: "banana" is not on the word list')
    },
    SLOW,
  )

  test(
    "refuses a name of digits only, and changes no file",
    () => {
      const ran = generateWith(({ base }) => {
        base["space"]["5"] = px
      })
      expect({ code: ran.code, changed: ran.changed }).toEqual({ code: 1, changed: [] })
      expect(ran.err).toContain('space.5: "5" is only digits')
    },
    SLOW,
  )

  test(
    "refuses a name that is reserved in Dart or in Rust, and changes no file",
    () => {
      const ran = generateWith(({ base }) => {
        base["space"].switch = px
        base["space"].loop = px
      })
      expect({ code: ran.code, changed: ran.changed }).toEqual({ code: 1, changed: [] })
      expect(ran.err).toContain('space.switch: "switch" is a reserved word in Dart')
      expect(ran.err).toContain('space.loop: "loop" is a reserved word in Rust')
    },
    SLOW,
  )
})

describe("the rule for the names of tokens", () => {
  /** What the rule says of one token with this name. */
  const refusals = (name: string) => {
    const path = name.split(".")
    const token: Token = { name, path, group: path[0]!, type: "dimension", light: 1, dark: 1 }
    return refuse({ root: "", tokens: new Map([[name, token]]) })
  }
  const reasons = (name: string) => refusals(name).map((refusal) => refusal.reason)

  test("takes every name of the token files", () => {
    expect(refuse({ root: "", tokens: readTokens() })).toEqual([])
  })

  test("reads every step of a name: the group, the middle and the end", () => {
    for (const name of ["banana.s4", "control.banana.sm", "control.touch.banana"])
      expect(reasons(name)).toEqual([expect.stringContaining(`${name}: "banana" is not on the word list`)])
  })

  test("a letter in front of the digits makes a name, when the word list holds it", () => {
    expect(reasons("space.s4")).toEqual([])
    expect(reasons("space.s5")).toEqual([expect.stringContaining('"s5" is not on the word list')])
  })

  test("a word that both languages reserve names both", () => {
    expect(reasons("space.for")).toEqual([
      expect.stringContaining('"for" is a reserved word in Dart and Rust'),
    ])
  })

  test("a name that every object inherits is not on the word list", () => {
    expect(reasons("space.constructor")).toEqual([expect.stringContaining("is not on the word list")])
  })

  test("a colour stands in the files of the modes, everything else in the base file", () => {
    expect(["color.banana", "space.banana"].map((name) => refusals(name)[0]?.place)).toEqual([
      "design/tokens/{light,dark}.tokens.json",
      "design/tokens/base.tokens.json",
    ])
  })
})
