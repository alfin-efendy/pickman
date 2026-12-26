import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const place = () => sandbox({ folders: ["tools/commands"] })

describe("the entrance of bun run pictures, compare and release", () => {
  test(
    "a command without a file answers Not built yet. with exit code 2",
    () => {
      const ran = runIn(place(), ["bun", "run", "pictures", "web"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 2 })
      expect(ran.text).toContain("Not built yet.")
      expect(ran.text).toContain("tools/commands/pictures.ts")
    },
    SLOW,
  )

  test(
    "each of the three commands of the plan answers the same, until its ticket fills it",
    () => {
      const where = place()
      for (const command of ["pictures", "compare", "release"]) {
        const ran = runIn(where, ["bun", "run", command])
        expect({ command, code: ran.code, told: ran.text.includes("Not built yet.") }).toEqual({
          command,
          code: 2,
          told: true,
        })
      }
    },
    SLOW,
  )

  test(
    "a name that no ticket ever fills answers the same",
    () => {
      const ran = runIn(place(), ["bun", "tools/commands/index.ts", "nothing-ever-fills-this"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 2 })
      expect(ran.text).toContain("Not built yet.")
      expect(ran.text).toContain("tools/commands/nothing-ever-fills-this.ts")
    },
    SLOW,
  )

  test(
    "a command with a file is started with the arguments behind it, and its exit code is handed back",
    () => {
      const where = sandbox({
        folders: ["tools/commands"],
        write: {
          "tools/commands/pictures.ts": [
            "export async function start(args: string[]): Promise<number> {",
            '  await Bun.write("taken.json", JSON.stringify(args))',
            "  return 3",
            "}",
            "",
          ].join("\n"),
        },
      })
      const ran = runIn(where, ["bun", "run", "pictures", "web", "spinner"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 3 })
      expect(ran.text).not.toContain("Not built yet.")
      expect(JSON.parse(readFileSync(join(where, "taken.json"), "utf8"))).toEqual(["web", "spinner"])
    },
    SLOW,
  )

  test(
    "the entrance itself is no command",
    () => {
      const ran = runIn(place(), ["bun", "tools/commands/index.ts"])
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("pictures")
      expect(ran.text).toContain("compare")
      expect(ran.text).toContain("release")
    },
    SLOW,
  )
})
