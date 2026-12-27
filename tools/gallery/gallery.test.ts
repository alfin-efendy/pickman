import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const place = () => sandbox({ folders: ["tools/gallery"] })

/** A platform file that writes down what open() was given, instead of opening a window. */
const trialPlatform = [
  "export async function open(page: string | undefined, choices: Record<string, string>): Promise<number> {",
  '  await Bun.write("taken.json", JSON.stringify({ page: page ?? null, choices }))',
  "  return 0",
  "}",
  "",
].join("\n")

const taken = (where: string) => JSON.parse(readFileSync(join(where, "taken.json"), "utf8"))

describe("bun run gallery", () => {
  test(
    "a platform without a file answers Not built yet. with exit code 2",
    () => {
      const where = place()
      for (const platform of ["web", "flutter", "egui"]) {
        rmSync(join(where, "tools", "gallery", `${platform}.ts`), { force: true })
        const ran = runIn(where, ["bun", "run", "gallery", platform])
        expect({ platform, code: ran.code, told: ran.text.includes("Not built yet.") }).toEqual({
          platform,
          code: 2,
          told: true,
        })
        expect(ran.text).toContain(`tools/gallery/${platform}.ts`)
      }
    },
    SLOW,
  )

  test(
    "hands the page and the four choices to open() of that platform",
    () => {
      const where = sandbox({ folders: ["tools/gallery"], write: { "tools/gallery/web.ts": trialPlatform } })
      const ran = runIn(where, [
        "bun",
        "run",
        "gallery",
        "web",
        "spinner",
        "--mode",
        "dark",
        "--accent",
        "violet",
        "--motion",
        "reduced",
        "--device",
        "phone",
      ])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(taken(where)).toEqual({
        page: "spinner",
        choices: { mode: "dark", accent: "violet", motion: "reduced", device: "phone" },
      })
    },
    SLOW,
  )

  test(
    "without a page it hands no page, and without a choice no choice",
    () => {
      const where = sandbox({ folders: ["tools/gallery"], write: { "tools/gallery/egui.ts": trialPlatform } })
      const ran = runIn(where, ["bun", "run", "gallery", "egui"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(taken(where)).toEqual({ page: null, choices: {} })
    },
    SLOW,
  )

  test(
    "takes --accent=violet as well as --accent violet",
    () => {
      const where = sandbox({ folders: ["tools/gallery"], write: { "tools/gallery/web.ts": trialPlatform } })
      runIn(where, ["bun", "run", "gallery", "web", "button", "--accent=violet"])
      expect(taken(where)).toEqual({ page: "button", choices: { accent: "violet" } })
    },
    SLOW,
  )

  test(
    "an accent outside the six is refused, with the six named",
    () => {
      const where = sandbox({ folders: ["tools/gallery"], write: { "tools/gallery/web.ts": trialPlatform } })
      const ran = runIn(where, ["bun", "run", "gallery", "web", "--accent", "puce"])
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("puce")
      for (const accent of ["black-and-white", "sky", "violet", "green", "amber", "red"]) {
        expect({ accent, named: ran.text.includes(accent) }).toEqual({ accent, named: true })
      }
    },
    SLOW,
  )

  test(
    "each of the six accents is taken",
    () => {
      const where = sandbox({ folders: ["tools/gallery"], write: { "tools/gallery/web.ts": trialPlatform } })
      for (const accent of ["black-and-white", "sky", "violet", "green", "amber", "red"]) {
        const ran = runIn(where, ["bun", "run", "gallery", "web", "--accent", accent])
        expect({ accent, code: ran.code }).toEqual({ accent, code: 0 })
        expect(taken(where)).toEqual({ page: null, choices: { accent } })
      }
    },
    SLOW,
  )

  test(
    "a platform that is none of the three is refused, with the three named",
    () => {
      const ran = runIn(place(), ["bun", "run", "gallery", "terminal"])
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("terminal")
      for (const platform of ["web", "flutter", "egui"]) {
        expect({ platform, named: ran.text.includes(platform) }).toEqual({ platform, named: true })
      }
    },
    SLOW,
  )

  test(
    "without a platform it names the three",
    () => {
      const ran = runIn(place(), ["bun", "run", "gallery"])
      expect(ran.code).toBe(2)
      for (const platform of ["web", "flutter", "egui"]) {
        expect({ platform, named: ran.text.includes(platform) }).toEqual({ platform, named: true })
      }
    },
    SLOW,
  )
})
