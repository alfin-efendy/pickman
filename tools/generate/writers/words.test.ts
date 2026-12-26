import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { testNeeding } from "../../check/needs"
import { SLOW } from "../../check/slow"
import { start } from "../../check/tool"
import { write } from "./words"

const ROOT = join(import.meta.dir, "..", "..", "..")
const places: string[] = []
const folder = () => {
  const place = mkdtempSync(join(tmpdir(), "pickman-words-"))
  places.push(place)
  return place
}
afterEach(() => {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

const KEYS = Object.keys(JSON.parse(readFileSync(join(ROOT, "design", "words.json"), "utf8")))

/** What the analyzer of Dart says about an application that gives these words. */
function analyze(given: string[]) {
  const place = folder()
  const list = readFileSync(join(ROOT, "flutter", "pickman", "lib", "src", "behavior", "words.dart"), "utf8")
  writeFileSync(join(place, "words.dart"), list)
  const words = given.map((key) => `${key}: 'x'`).join(", ")
  writeFileSync(join(place, "own.dart"), `import 'words.dart';\n\nconst own = PmWords(${words});\n`)
  return start(["dart", "analyze", "--format", "machine", place])
}

describe("PmWords in Dart", () => {
  testNeeding("dart")(
    "compiles with all 11 words, and not without `back`",
    () => {
      expect(KEYS.length).toBe(11)
      const whole = analyze(KEYS)
      expect({ code: whole.code, text: whole.text }).toMatchObject({ code: 0 })
      const incomplete = analyze(KEYS.filter((key) => key !== "back"))
      expect(incomplete.text).toContain("ERROR|COMPILE_TIME_ERROR|MISSING_REQUIRED_ARGUMENT")
      expect(incomplete.text).toContain("'back'")
    },
    SLOW,
  )
})

describe("the writer of the words", () => {
  const written = (list: Record<string, string>) => {
    const root = folder()
    mkdirSync(join(root, "design"))
    writeFileSync(join(root, "design", "words.json"), JSON.stringify(list))
    return write({ root, tokens: new Map() }).map((file) => file.content)
  }

  test("keeps the signs that a language reads as its own", () => {
    const [web, dart, rust] = written({ results: `{count} "x" 'y' $z \\` }) as [string, string, string]
    expect(web).toContain(String.raw`results: "{count} \"x\" 'y' $z \\",`)
    expect(dart).toContain(String.raw`results: '{count} "x" \'y\' \$z \\',`)
    expect(rust).toContain(String.raw`results: "{count} \"x\" 'y' $z \\".to_owned(),`)
  })

  test("refuses an empty word, and `results` without a place for the number", () => {
    expect(() => written({ results: "many" })).toThrow("design/words.json")
    expect(() => written({ results: "{count}", back: "" })).toThrow("design/words.json")
  })
})
