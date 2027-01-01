// The clones that the trials of the release are made of have to hold still while git reads them.

import { afterAll, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { SLOW } from "../../check/slow"
import { change, clone, removeClones, temporary } from "./clone"

afterAll(removeClones, SLOW)

// After a commit git may start `git maintenance` and let it run on by itself. It packs the loose objects
// and deletes them, and a clone that copies them at that moment ends with "failed to copy file".
test(
  "a commit in a trial repository starts no upkeep of git behind its back",
  () => {
    // Without this, a repository of an earlier test file would be taken, and its commits would not be seen.
    removeClones()
    const trace = join(temporary("release-trace"), "trace.log")
    const before = process.env["GIT_TRACE2"]
    process.env["GIT_TRACE2"] = trace
    try {
      change(clone(), "package.json", (text) => `${text}\n`)
    } finally {
      if (before === undefined) delete process.env["GIT_TRACE2"]
      else process.env["GIT_TRACE2"] = before
    }
    const started = readFileSync(trace, "utf8")
      .split("\n")
      .filter((line) => line.includes("child_start"))
    expect(started.join("\n")).not.toContain("git maintenance")
    // The trace was written, so the line above has looked at something.
    expect(readFileSync(trace, "utf8")).toContain("cmd_name commit")
  },
  SLOW,
)
