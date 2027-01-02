import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const FILE = join(import.meta.dir, "..", "..", ".github", "dependabot.yml")

type Entry = {
  "package-ecosystem"?: string
  directory?: string
  directories?: string[]
  schedule?: { interval?: string; day?: string }
  groups?: Record<string, unknown>
  "open-pull-requests-limit"?: number
  cooldown?: Record<string, unknown>
  ignore?: Record<string, unknown>[]
}
type Dependabot = { version?: number; updates?: Entry[] }

const dependabot = (existsSync(FILE) ? Bun.YAML.parse(readFileSync(FILE, "utf8")) : {}) as Dependabot
const entries = dependabot.updates ?? []
const names = entries.map((entry) => entry["package-ecosystem"])
const each = <T>(of: (entry: Entry) => T) =>
  Object.fromEntries(entries.map((entry) => [entry["package-ecosystem"], of(entry)]))
const all = <T>(value: T) => ({ bun: value, cargo: value, pub: value, "github-actions": value })

describe("what Dependabot is told", () => {
  test("names Bun, Cargo, Pub and GitHub Actions, each where its manifests stand", () => {
    expect(dependabot.version).toBe(2)
    expect(names.toSorted()).toEqual(["bun", "cargo", "github-actions", "pub"])
    // Both Flutter packages, although only the gallery has a lock file.
    expect(each(({ directory, directories }) => directories ?? [directory])).toEqual({
      bun: ["/"],
      cargo: ["/rust"],
      pub: ["/flutter/pickman", "/flutter/gallery"],
      "github-actions": ["/"],
    })
  })

  test("reads each of them every week on Saturday", () => {
    expect(each(({ schedule }) => schedule)).toEqual(all({ interval: "weekly", day: "saturday" }))
  })

  test("puts the minor and patch updates of each into one group", () => {
    expect(each(({ groups }) => Object.values(groups ?? {}))).toEqual(
      all([{ patterns: ["*"], "update-types": ["minor", "patch"] }]),
    )
  })

  test("has at most 5 pull requests of each open at a time", () => {
    expect(each((entry) => entry["open-pull-requests-limit"])).toEqual(all(5))
  })

  // GitHub applies a cooldown to version updates only, so it holds back no mended vulnerability.
  test("takes no version that is younger than 7 days", () => {
    expect(each(({ cooldown }) => cooldown)).toEqual(all({ "default-days": 7 }))
  })

  // An entry of `ignore` with versions or update types would leave a part of the versions in.
  test("leaves out the four of Bun that are raised by hand, and nothing else", () => {
    const byHand = ["svelte", "svelte-oldest", "@playwright/test", "typescript"]
    expect(each(({ ignore }) => ignore ?? [])).toEqual({
      ...all([]),
      bun: byHand.map((name) => ({ "dependency-name": name })),
    })
  })
})
