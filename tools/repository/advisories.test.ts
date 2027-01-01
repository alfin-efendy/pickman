// The advisories that OSV-Scanner lets pass, in osv-scanner.toml. Whether the scanner takes them as they
// stand there is seen where it runs, in the job Dependencies of security.yml.

import { expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const file = join(import.meta.dir, "..", "..", "osv-scanner.toml")
// The text and not Bun.TOML: a date of TOML has no one form in JavaScript, and its form is what is asked here.
const text = existsSync(file) ? readFileSync(file, "utf8").replaceAll(/^\s*#.*$/gm, "") : ""
const accepted = text
  .split("[[IgnoredVulns]]")
  .slice(1)
  .map((entry) => ({
    id: /^id = "(.+)"$/m.exec(entry)?.[1],
    until: /^effectiveUntil = (\d{4}-\d{2}-\d{2})$/m.exec(entry)?.[1],
    reason: /^reason = "(.+)"$/m.exec(entry)?.[1],
  }))

test("the notices about the four unmaintained crates are accepted until 2027-07-01", () => {
  const first = ["RUSTSEC-2026-0192", "RUSTSEC-2026-0370", "RUSTSEC-2026-0371", "RUSTSEC-2026-0372"]
  expect(accepted.filter(({ id }) => first.includes(id ?? "")).map(({ id, until }) => [id, until])).toEqual(
    first.map((id) => [id, "2027-07-01"]),
  )
})

test("each accepted advisory names its id, a date and a reason of its own", () => {
  expect(accepted.length).toBeGreaterThan(0)
  for (const entry of accepted)
    expect(entry).toEqual({
      id: expect.any(String),
      until: expect.any(String),
      reason: expect.stringMatching(/\S+ \S+ \S+/),
    })
  expect(new Set(accepted.map(({ reason }) => reason)).size).toBe(accepted.length)
})

test("nothing is accepted for a whole package or without an end", () => {
  expect(text).not.toContain("PackageOverrides")
})
