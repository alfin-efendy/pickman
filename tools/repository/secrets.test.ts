// The findings that Gitleaks lets pass, in .gitleaks.toml. Whether it takes them as they stand there is seen
// where it runs, in the job Secrets of security.yml.

import { expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
type Accepted = {
  description?: string
  targetRules?: string[]
  condition?: string
  paths?: string[]
  regexes?: string[]
}
type Config = {
  extend?: { useDefault?: boolean }
  rules?: unknown
  allowlist?: unknown
  allowlists?: Accepted[]
}

const file = join(ROOT, ".gitleaks.toml")
const config = (existsSync(file) ? Bun.TOML.parse(readFileSync(file, "utf8")) : {}) as Config

test("the rules are those of Gitleaks: a configuration of its own would otherwise have none", () => {
  expect(config.extend).toEqual({ useDefault: true })
  expect(config.rules).toBeUndefined()
})

test("each accepted finding names one rule, one value in one file, and a reason", () => {
  expect(config.allowlist).toBeUndefined()
  expect(config.allowlists?.length).toBeGreaterThan(0)
  for (const { description, targetRules, condition, paths = [], regexes = [] } of config.allowlists ?? []) {
    expect(description).toMatch(/\S+ \S+ \S+/)
    expect(targetRules).toHaveLength(1)
    // Else the value is accepted in every file, and every value in this one.
    expect(condition).toBe("AND")
    expect([paths.length, regexes.length]).toEqual([1, 1])
    for (const pattern of [...paths, ...regexes]) expect(pattern).toMatch(/^\^[^*?|[\]()]+\$$/)
    const named = paths[0]?.slice(1, -1).replaceAll("\\", "") ?? ""
    expect({ named, there: existsSync(join(ROOT, named)) }).toEqual({ named, there: true })
  }
})
