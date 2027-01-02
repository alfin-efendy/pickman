import { afterEach, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { ROOT } from "../../check/sandbox"
import { readTokens } from "../tokens"
import { GENERATED_BY } from "../types"
import { write } from "./cases-flutter"

const ASSETS = "flutter/gallery/assets/contracts"
const EXAMPLES = "flutter/gallery/lib/examples.g.dart"

const places: string[] = []
afterEach(() => places.splice(0).forEach((place) => rmSync(place, { recursive: true, force: true })))

const bytes = (path: string) => readFileSync(path, "utf8")

/** The files that the writer makes of the design folder, after a test has changed a copy of it. */
function written(change: (design: string) => void = () => {}): Map<string, string> {
  const root = mkdtempSync(join(tmpdir(), "pickman-cases-"))
  places.push(root)
  const design = join(root, "design")
  mkdirSync(design)
  for (const part of ["tokens", "component.schema.json", "components", "gallery"])
    cpSync(join(ROOT, "design", part), join(design, part), { recursive: true })
  change(design)
  return new Map(write({ root, tokens: readTokens(design) }).map(({ path, content }) => [path, content]))
}

/** Changes one file of the design folder as JSON. */
// A file of the design as JSON, which a test changes at any depth.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const edit = (design: string, file: string, change: (json: { [key: string]: any }) => void) => {
  const json = JSON.parse(bytes(join(design, file)))
  change(json)
  writeFileSync(join(design, file), JSON.stringify(json, null, 2))
}

describe("the contracts in the assets of the Flutter gallery", () => {
  test("are those of design/components/, built or not, byte for byte", () => {
    const files = written()
    const names = readdirSync(join(ROOT, "design", "components"))
    expect(names).toContain("button.json")
    // Only the names, because a contract is long.
    const same = names.filter(
      (name) => files.get(`${ASSETS}/${name}`) === bytes(join(ROOT, "design", "components", name)),
    )
    expect(same).toEqual(names)
    expect([...files.keys()].filter((path) => path.startsWith(ASSETS))).toHaveLength(names.length)
  })

  test("stand in a folder that the gallery takes along whole", () => {
    const manifest = Bun.YAML.parse(bytes(join(ROOT, "flutter", "gallery", "pubspec.yaml"))) as {
      flutter?: { assets?: string[] }
    }
    expect(manifest.flutter?.assets).toEqual(["assets/contracts/"])
  })
})

describe("the examples of the Flutter gallery", () => {
  const spinner = (text: string) => /'spinner': \[\n([^]*?)\n {2}\],/.exec(text)?.[1]

  test("are those of design/gallery/ for each built component, as Dart", () => {
    const text = written((design) => {
      edit(design, "components/button.json", (contract) => {
        contract.platforms.flutter = "Not built yet."
      })
      edit(design, "gallery/spinner.json", (gallery) => {
        gallery.examples = [
          { name: "medium", moves: true },
          { name: "costs", with: { label: "It's $5" }, textScale: 1.5, do: [{ hover: "spinner" }] },
        ]
      })
    }).get(EXAMPLES)!
    expect(text.split("\n")[0]).toBe(`// ${GENERATED_BY}`)
    expect(spinner(text)).toBe(
      [
        "    {'name': 'medium', 'moves': true},",
        "    {'name': 'costs', 'with': {'label': 'It\\'s \\$5'}, 'textScale': 1.5, 'do': [{'hover': 'spinner'}]},",
      ].join("\n"),
    )
    expect(text).not.toContain("'button': [")
  })

  test("leave out one of another platform", () => {
    const text = written((design) =>
      edit(design, "gallery/spinner.json", (gallery) => {
        gallery.examples[1].only = ["web"]
        gallery.examples[2].only = ["flutter", "egui"]
      }),
    ).get(EXAMPLES)!
    expect(spinner(text)).not.toContain("'small'")
    expect(spinner(text)).toContain("'large'")
  })

  test("come with the option that each event of a built component changes", () => {
    const text = written((design) =>
      edit(design, "components/switch.json", (contract) => (contract.platforms.flutter = true)),
    ).get(EXAMPLES)!
    expect(text).toContain("'switch': {'onCheckedChange': 'checked'},")
    expect(text).toContain("'spinner': {},")
  })
})
