import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { readFont } from "./read"

const ROOT = join(import.meta.dir, "..", "..")
const bytes = (path: string) => new Uint8Array(readFileSync(join(ROOT, path)))
const text = (path: string) => readFileSync(join(ROOT, path), "utf8")
const sha256 = (path: string) => createHash("sha256").update(bytes(path)).digest("hex")

type Original = {
  version: string
  archive: { url: string; sha256: string }
  font: { path: string; sha256: string }
  licence: { path: string; sha256: string; file: string }
}
type Cut = {
  originalBytes: number
  originalCharacters: string[]
  files: Record<string, { bytes: number; sha256: string }>
}

const originals = JSON.parse(text("design/fonts/originals.json")) as Record<string, Original>
const cut = JSON.parse(text("design/fonts/cut.json")) as Record<string, Cut>

/** Where each package keeps the two fonts, written out here so that a lost copy is seen. */
const FILES = {
  Inter: [
    "flutter/pickman/fonts/Inter.ttf",
    "rust/crates/tokens/fonts/Inter.ttf",
    "web/svelte/src/tokens/fonts/Inter.woff2",
  ],
  "JetBrains Mono": [
    "flutter/pickman/fonts/JetBrainsMono.ttf",
    "rust/crates/tokens/fonts/JetBrainsMono.ttf",
    "web/svelte/src/tokens/fonts/JetBrainsMono.woff2",
  ],
}
const EVERY = Object.entries(FILES).flatMap(([family, files]) => files.map((file) => ({ family, file })))

/** The characters of the original, from "0020-007E" and "00A0". */
const charactersOf = (family: string): string[] =>
  (cut[family] as Cut).originalCharacters.flatMap((range) => {
    const [first, last = first] = range.split("-").map((end) => parseInt(end, 16)) as [number, number?]
    return Array.from({ length: last - first + 1 }, (_, step) => String.fromCodePoint(first + step))
  })

const missingIn = (file: string, wanted: string[]) => {
  const { characters } = readFont(bytes(file))
  return wanted.filter((character) => !characters.has(character.codePointAt(0) as number))
}

describe("the characters of the cut fonts", () => {
  const promised = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Sc}\u2000-\u206f]/u

  test.each(EVERY)("$file has every letter, punctuation and currency of its original", ({ family, file }) => {
    const wanted = charactersOf(family).filter((character) => promised.test(character))
    // Both originals have hundreds of these; fewer would mean that the list was not read.
    expect(wanted.length).toBeGreaterThan(500)
    expect(missingIn(file, wanted)).toEqual([])
  })

  test.each(EVERY)("$file has …, •, € and ₫, and the digits", ({ file }) => {
    expect(missingIn(file, [..."…•€₫0123456789"])).toEqual([])
  })

  test.each(EVERY)("$file has the minus, the trade mark, the numero sign and the ten arrows", ({ file }) => {
    expect(missingIn(file, [..."−™№←↑→↓↔↕↖↗↘↙"])).toEqual([])
  })
})

describe("the weights of Inter", () => {
  test.each(FILES.Inter)("%s has an axis of weight that reaches 400, 500 and 600", (file) => {
    const weight = readFont(bytes(file)).axes.find((axis) => axis.tag === "wght")
    expect(weight).toBeDefined()
    expect(weight?.min).toBeLessThanOrEqual(400)
    expect(weight?.max).toBeGreaterThanOrEqual(600)
  })

  test.each(EVERY)("$file has no axis that a browser moves by itself and Flutter does not", ({ file }) => {
    expect(readFont(bytes(file)).axes.map((axis) => axis.tag)).toEqual(["wght"])
  })
})

describe("the figures of equal width", () => {
  test.each(FILES.Inter)("%s gives all ten digits one width with tnum, and not without it", (file) => {
    const font = readFont(bytes(file))
    const widths = (features: string[]) =>
      new Set([..."0123456789"].map((digit) => font.width(digit, features)))
    expect(widths(["tnum"]).size).toBe(1)
    expect(widths([]).size).toBeGreaterThan(1)
  })
})

describe("where the cut fonts come from", () => {
  test("each original has its version and its address at the official project", () => {
    const releases = {
      Inter: "https://github.com/rsms/inter/releases/download/",
      "JetBrains Mono": "https://github.com/JetBrains/JetBrainsMono/releases/download/",
    }
    expect(Object.keys(originals)).toEqual(Object.keys(releases))
    for (const [family, release] of Object.entries(releases)) {
      const { version, archive } = originals[family] as Original
      expect(archive.url).toStartWith(`${release}v${version}/`)
    }
  })

  test.each(EVERY)("$file is byte for byte what the command wrote", ({ family, file }) => {
    expect((cut[family] as Cut).files[file]).toEqual({ bytes: bytes(file).length, sha256: sha256(file) })
  })

  test.each(EVERY)("the unchanged licence of its project lies beside $file", ({ family, file }) => {
    const { licence } = originals[family] as Original
    for (const folder of ["design/fonts", dirname(file)]) {
      const place = `${folder}/${licence.file}`
      expect({ place, sha256: existsSync(join(ROOT, place)) ? sha256(place) : "" }).toEqual({
        place,
        sha256: licence.sha256,
      })
    }
  })

  test.each(EVERY)("$file keeps its licence and its name, which the licence does not reserve", (entry) => {
    const { licence } = originals[entry.family] as Original
    // A project that reserves its name says so beside its copyright, above the text of the licence.
    const [copyright = ""] = text(`design/fonts/${licence.file}`).split("-----")
    expect(copyright).toStartWith("Copyright")
    expect(copyright).not.toMatch(/reserved font name/i)
    const { names } = readFont(bytes(entry.file))
    expect(names.get(1)).toStartWith(entry.family)
    expect(names.get(0)).toStartWith("Copyright")
    expect(names.get(13)).toContain("SIL Open Font License, Version 1.1")
  })
})

describe("the size of the cut fonts", () => {
  const embedded = (family: keyof typeof FILES) =>
    bytes(FILES[family].find((file) => file.startsWith("rust/")) as string).length

  test("the Rust crate, which embeds both, grows by less than 600 kB", () => {
    expect(embedded("Inter") + embedded("JetBrains Mono")).toBeLessThan(600_000)
  })

  test("Inter is less than half of the 877 kB it had", () => {
    expect(embedded("Inter")).toBeLessThan(877_000 / 2)
  })
})
