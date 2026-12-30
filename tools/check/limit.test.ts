import { afterEach, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, ROOT, runIn, sandbox } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

test(
  "`bun test` gives every test and hook of every file the limit of limit.ts, but not one that has its own",
  () => {
    const limit = readFileSync(join(ROOT, "tools/check/limit.ts"), "utf8")
    const place = sandbox({
      checks: [],
      write: {
        // The same file with a limit that nobody has to wait for.
        "tools/check/limit.ts": limit.replace("60_000", "300"),
        "tools/trial/a.test.ts": 'import { test } from "bun:test"\ntest("is the first file", () => {})\n',
        "tools/trial/b.test.ts": [
          'import { beforeEach, describe, test } from "bun:test"',
          'test("hangs", () => new Promise(() => {}))',
          'test("has its own", () => Bun.sleep(600), 5_000)',
          'describe("a group", () => {',
          "  beforeEach(() => new Promise(() => {}))",
          '  test("has a hook that hangs", () => {})',
          "})",
          "",
        ].join("\n"),
      },
    })
    const { text } = runIn(place, ["bun", "test", "tools/trial"])
    expect(text).toMatch(/\(fail\) hangs .*\r?\n.*this test timed out after 300ms/)
    expect(text).toMatch(/\(fail\) a group > has a hook that hangs .*\r?\n.*hook timed out/)
    expect(text).toContain("(pass) has its own")
    expect(text).toContain("(pass) is the first file")
  },
  SLOW,
)
