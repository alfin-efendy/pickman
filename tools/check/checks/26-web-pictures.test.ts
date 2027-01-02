// The three checks of the pictures, together: what holds for one of them holds for the others.

import { afterEach, describe, expect, test } from "bun:test"
import { rmSync } from "node:fs"
import { join } from "node:path"

import { TWO, trialPlatform } from "../../pictures/trial"
import { removeSandboxes, runCheck, runIn, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const CHECKS = ["26-web-pictures.ts", "35-flutter-pictures.ts", "45-rust-pictures.ts"]

/** The platforms by the system their pictures belong to, each with its part and its accepted pictures. */
const LINUX = [
  { platform: "web", part: "web", named: "the web", accepted: "web/gallery/pictures" },
  { platform: "flutter", part: "flutter", named: "Flutter", accepted: "flutter/gallery/pictures" },
]
const WINDOWS = [{ platform: "egui", part: "rust", named: "egui", accepted: "rust/gallery/pictures" }]
const ALL = [...LINUX, ...WINDOWS]
const here = { linux: LINUX, win32: WINDOWS }[process.platform as string] ?? []
const elsewhere = ALL.filter((one) => !here.includes(one))

/** A copy in which only what a test writes makes pictures, and no gallery of the kit. */
const place = (write: Record<string, string> = {}) => {
  const where = sandbox({ checks: CHECKS, files: [".gitignore"], write, git: true })
  for (const { platform } of ALL) {
    const file = `tools/pictures/${platform}.ts`
    if (!(file in write)) rmSync(join(where, file), { force: true })
  }
  return where
}

const drawing = (platform: string, examples = TWO as Parameters<typeof trialPlatform>[0]) => ({
  [`tools/pictures/${platform}.ts`]: trialPlatform(examples),
})

describe("the checks of the pictures", () => {
  test(
    "say of each platform that belongs to another system that its pictures were left out",
    () => {
      // A platform that would break down shows that it is not even started.
      const write = Object.fromEntries(
        elsewhere.map(({ platform }) => [`tools/pictures/${platform}.ts`, 'throw new Error("started")\n']),
      )
      const ran = runCheck(place(write))
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      for (const { named } of elsewhere) expect(ran.text).toContain(`the pictures of ${named} were left out`)
      for (const { named } of here) expect(ran.text).not.toContain(`the pictures of ${named} were left out`)
    },
    SLOW,
  )

  for (const { platform, part, named, accepted } of here) {
    test(
      `say in the part ${part} that ${named} has no pictures yet, as long as nothing makes them`,
      () => {
        const ran = runCheck(place(), part)
        expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
        expect(ran.text).toContain(`tools/pictures/${platform}.ts`)
      },
      SLOW,
    )

    test(
      `fail in the part ${part} for each picture of ${named} that is not as accepted, and name its place`,
      () => {
        const where = place(drawing(platform))
        const fresh = runCheck(where, part)
        expect(fresh.code).toBe(1)
        expect(fresh.text).toContain(`${accepted}/trial/first-box.light.png: `)
        expect(fresh.text).toContain("4 failures in")

        runIn(where, ["bun", "run", "pictures", platform, "--accept"])
        const accepting = runCheck(where, part)
        expect({ code: accepting.code, text: accepting.text }).toMatchObject({ code: 0 })
      },
      SLOW,
    )

    test(
      `fail in the part ${part} when the platform breaks down, with what it said`,
      () => {
        const ran = runCheck(
          place({ [`tools/pictures/${platform}.ts`]: 'throw new Error("no gallery here")\n' }),
          part,
        )
        expect(ran.code).toBe(1)
        expect(ran.text).toContain("no gallery here")
      },
      SLOW,
    )
  }
})
