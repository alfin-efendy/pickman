import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { TRIAL_CHECKS } from "./checks-of-a-test"
import { commandsOf, runAll } from "./run"
import type { Plan } from "./plan"

const places: string[] = []
afterEach(() => {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

const file = () => {
  const place = mkdtempSync(join(tmpdir(), "pickman-repeat-"))
  places.push(place)
  return join(place, "repeat.txt")
}

const PLAN: Plan = {
  jobs: {
    static: { run: true, checks: ["21-web-format", "22-web-types"], shares: ["1/1"] },
    browser: { run: true, checks: ["24-web-browser"], shares: ["1/2", "2/2"] },
    rust: { run: true, checks: [], shares: ["1/1"] },
  },
  join: ["web", "rust"],
}

describe("the commands of a job of ci.yml", () => {
  test("are one bun run check for each of its checks, with the share of a check that is split", () => {
    expect(commandsOf(PLAN, { job: "browser", share: "2/2" }, TRIAL_CHECKS)).toEqual([
      ["--only", "24-web-browser", "--shard", "2/2"],
    ])
    expect(commandsOf(PLAN, { job: "static", share: "1/1" }, TRIAL_CHECKS)).toEqual([
      ["--only", "21-web-format"],
      ["--only", "22-web-types"],
    ])
  })

  test("are none for the job that a push to main has only build", () => {
    expect(commandsOf(PLAN, { job: "rust", share: "1/1" }, TRIAL_CHECKS)).toEqual([])
  })

  test("of the gate are the join of the parts that Plan names", () => {
    expect(commandsOf(PLAN, { join: "build/records" }, TRIAL_CHECKS)).toEqual([
      ["web", "rust", "--join", "build/records"],
    ])
  })

  test("of the gate are none when Plan names no part, because a join without parts asks for all", () => {
    expect(commandsOf({ ...PLAN, join: [] }, { join: "build/records" }, TRIAL_CHECKS)).toEqual([])
  })

  test("are refused for a job that the plan does not have", () => {
    expect(() => commandsOf(PLAN, { job: "nobody", share: "1/1" }, TRIAL_CHECKS)).toThrow("nobody")
  })
})

describe("the step that runs the checks", () => {
  /** Runs the commands, of which those with `failing` in them end with 1. */
  const run = (commands: string[][], failing: string[]) => {
    const repeat = file()
    const ran: string[] = []
    const said: string[] = []
    const code = runAll(
      commands,
      repeat,
      (args) => {
        ran.push(args.join(" "))
        return failing.some((name) => args.includes(name)) ? 1 : 0
      },
      (line) => said.push(line),
    )
    const written = existsSync(repeat) ? readFileSync(repeat, "utf8") : undefined
    return { code, ran, said, written }
  }

  test("ends its log with the command that repeats the check that failed, with its share", () => {
    const { code, said, written } = run([["--only", "24-web-browser", "--shard", "2/2"]], ["24-web-browser"])
    expect(code).toBe(1)
    expect(said.at(-1)).toBe("bun run check --only 24-web-browser --shard 2/2")
    expect(written).toBe("bun run check --only 24-web-browser --shard 2/2\n")
  })

  test("runs every check, also after one that failed, and names only those that failed", () => {
    const commands = [
      ["--only", "a"],
      ["--only", "b"],
      ["--only", "c"],
    ]
    const { code, ran, written } = run(commands, ["a", "c"])
    expect(code).toBe(1)
    expect(ran).toEqual(["--only a", "--only b", "--only c"])
    expect(written).toBe("bun run check --only a\nbun run check --only c\n")
  })

  test("names a check that it started and whose end it did not see", () => {
    const repeat = file()
    expect(() =>
      runAll(
        [["--only", "a"]],
        repeat,
        () => {
          throw new Error("killed")
        },
        () => {},
      ),
    ).toThrow("killed")
    expect(readFileSync(repeat, "utf8")).toBe("bun run check --only a\n")
  })

  test("names no command when every check passed, also not one of an earlier run", () => {
    const repeat = file()
    writeFileSync(repeat, "bun run check --only old\n")
    const code = runAll(
      [["--only", "a"]],
      repeat,
      () => 0,
      () => {},
    )
    expect(code).toBe(0)
    expect(existsSync(repeat)).toBe(false)
  })
})
