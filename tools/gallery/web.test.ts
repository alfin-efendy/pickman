// What `bun run gallery web` refuses. That it opens the gallery is seen in a browser, by
// web/gallery/tests/gallery.spec.ts.

import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const place = (modules = true) =>
  sandbox({
    write: {
      "web/gallery/src/pages/tokens/index.ts": "export default []",
      "web/gallery/src/components/spinner/example.svelte": "",
    },
    modules,
  })

const gallery = (where: string, ...words: string[]) =>
  runIn(where, ["bun", "run", "gallery", "web", ...words])

describe("bun run gallery web", () => {
  for (const [words, named] of [
    [["tokn"], ["tokn", "tokens, spinner"]],
    [
      ["tokens", "--mode", "dim"],
      ["dim", "system, light, dark"],
    ],
    [
      ["tokens", "--motion", "none"],
      ["none", "system, reduced"],
    ],
    [["tokens", "--device", "phone"], ["--device"]],
  ] as const) {
    test(
      `refuses ${words.join(" ")} and says what there is`,
      () => {
        const ran = gallery(place(), ...words)
        expect(ran.code).toBe(2)
        for (const word of named) expect(ran.err).toContain(word)
      },
      SLOW,
    )
  }

  test(
    "without the installed packages it says so",
    () => {
      const ran = gallery(place(false), "tokens")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("vite is not installed")
    },
    SLOW,
  )
})
