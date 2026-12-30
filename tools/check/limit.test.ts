import { afterEach, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, ROOT, runIn, sandbox } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

/** What takes 1 s runs out of the time of the copy, and would not run out of Bun's own five seconds. */
const trial = [
  'import { beforeEach, describe, test } from "bun:test"',
  'test("is slow", () => Bun.sleep(1_000))',
  'test("is slow and has its own limit", () => Bun.sleep(1_000), 60_000)',
  'describe("a group", () => {',
  "  beforeEach(() => Bun.sleep(1_000))",
  '  test("has a slow hook", () => {})',
  "})",
  "",
].join("\n")

test(
  "`bun test` gives every test and hook of every file the limit of limit.ts, but not one that has its own",
  () => {
    const limit = readFileSync(join(ROOT, "tools/check/limit.ts"), "utf8")
    const place = sandbox({
      checks: [],
      write: {
        "tools/check/limit.ts": limit.replace("60_000", "300"),
        // Two that are the same, because the systems do not start with the same file.
        "tools/trial/a.test.ts": trial,
        "tools/trial/b.test.ts": trial,
      },
    })
    const { text } = runIn(place, ["bun", "test", "tools/trial"])
    const ended = [...text.matchAll(/^\((pass|fail)\) (.+) \[/gm)].map(([, how, name]) => `${how}: ${name}`)
    const ofOne = ["fail: is slow", "pass: is slow and has its own limit", "fail: a group > has a slow hook"]
    expect(ended).toEqual([...ofOne, ...ofOne])
    expect(text).toContain("this test timed out after 300ms")
  },
  SLOW,
)
