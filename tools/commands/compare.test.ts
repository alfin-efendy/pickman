// `bun run compare` in a copy of the repository whose three platforms are trials, or real ones on a
// machine that lacks their tool. What the page holds is proven in tools/compare/page.test.ts.

import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { pathWithout, removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"
import { PLATFORMS } from "../pictures/compare"
import { decode } from "../pictures/png"
import { TWO, trialPlatform } from "../pictures/trial"

afterEach(removeSandboxes)

const NAMES = Object.keys(PLATFORMS) as (keyof typeof PLATFORMS)[]

const INDEX = "build/compare/index.html"

/** A second page of a trial platform, which it draws with the first one. */
const OTHER = `if (pages.length === 0 || pages.includes("other")) {
    mkdirSync(join(folder, "other"), { recursive: true })
    writeFileSync(join(folder, "other", "box.light.png"), encode({ width: 1, height: 1, data: new Uint8Array(4) }))
    writeFileSync(join(folder, "other", "box.dark.png"), encode({ width: 1, height: 1, data: new Uint8Array(4) }))
  }`

/** A copy with three trial platforms, a folder with spaces in its name, and accepted pictures. */
function place(
  platforms: Partial<Record<keyof typeof PLATFORMS, string>> = {},
  write = {},
  folders: string[] = [],
): string {
  const trial = trialPlatform(TWO, { after: OTHER })
  return sandbox({
    name: "pickman two words ",
    // The reader of the contracts measures colours with the second one.
    files: [".gitignore", "web/svelte/src/behavior/accent.ts"],
    // The page says how high a control is.
    folders: ["design/tokens", ...folders],
    write: {
      ...Object.fromEntries(NAMES.map((name) => [`tools/pictures/${name}.ts`, platforms[name] ?? trial])),
      ...Object.fromEntries(
        NAMES.map((name) => [`${PLATFORMS[name].accepted}/trial/first-box.light.png`, "accepted before"]),
      ),
      ...write,
    },
    git: true,
  })
}

const compare = (where: string, ...args: string[]) => runIn(where, ["bun", "run", "compare", ...args])

/** What git says of a copy, with every file that is new. */
const statusOf = (where: string) => runIn(where, ["git", "status", "--porcelain", "-uall"]).out

const pageIn = (where: string) => readFileSync(join(where, INDEX), "utf8")

describe("bun run compare", () => {
  test(
    "pictures every page of the three platforms in scale 2, writes the page and prints its path",
    () => {
      const where = place()
      const before = statusOf(where)
      const ran = compare(where)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.out.trimEnd().split(/\r?\n/).at(-1)).toBe(join(where, INDEX))

      const html = pageIn(where)
      for (const name of NAMES) {
        for (const picture of ["trial/first-box", "trial/second-box", "other/box"]) {
          for (const mode of ["light", "dark"]) {
            const path = `${name}/${picture}.${mode}.png`
            expect({ path, isShown: html.includes(`src="${path}"`) }).toEqual({ path, isShown: true })
            expect({ path, stands: existsSync(join(where, "build/compare", path)) }).toMatchObject({
              stands: true,
            })
          }
        }
        // A trial platform draws 4 by 2 in scale 1.
        const { width, height } = decode(
          readFileSync(join(where, "build/compare", name, "trial/first-box.light.png")),
        )
        expect([width, height]).toEqual([8, 4])
      }

      // It accepts nothing, and leaves nothing behind that git would see.
      expect(before).toContain(".gitignore")
      expect(statusOf(where)).toBe(before)
      for (const { accepted } of Object.values(PLATFORMS)) {
        expect(readFileSync(join(where, accepted, "trial/first-box.light.png"), "utf8")).toBe(
          "accepted before",
        )
        expect(readdirSync(join(where, accepted))).toEqual(["trial"])
      }
    },
    SLOW,
  )

  test(
    "pictures one page alone when one is asked for, and forgets what the last run made",
    () => {
      const where = place()
      expect(compare(where, "other").code).toBe(0)
      expect(pageIn(where)).not.toContain("trial/")

      const ran = compare(where, "trial")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(pageIn(where)).toContain("web/trial/first-box.light.png")
      expect(pageIn(where)).not.toContain("other/")
      expect(readdirSync(join(where, "build/compare/web"))).toEqual(["trial"])
    },
    SLOW,
  )

  test(
    "names a platform whose tool is missing on the page and in the output, and ends with 1",
    () => {
      const real = readFileSync(join(import.meta.dir, "../pictures/flutter.ts"), "utf8")
      const where = place({ flutter: real }, { "flutter/gallery/pubspec.yaml": "name: trial\n" })
      const ran = runIn(where, ["bun", "run", "compare"], pathWithout("flutter"))
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      const reason = "Flutter broke down: Flutter is not on the PATH. versions.json asks for Flutter"
      expect(ran.text).toContain(reason)
      expect(ran.text).toContain(join(where, INDEX))
      expect(pageIn(where)).toContain(reason)
      // The other two stand on the page all the same.
      expect(pageIn(where)).toContain('src="web/trial/first-box.light.png"')
      expect(pageIn(where)).toContain('src="egui/trial/first-box.light.png"')
    },
    SLOW,
  )

  test(
    "shows what a platform made before it broke down, and what it said",
    () => {
      const breaks = trialPlatform(TWO, {
        after: 'console.log("\\u001b[31mtrial, open <cannot> be drawn\\u001b[0m")\n  process.exit(7)',
      })
      const where = place({ egui: breaks })
      const ran = compare(where, "trial")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      expect(ran.text).toContain("egui broke down: tools/pictures/egui.ts ended with 7")
      expect(pageIn(where)).toContain("trial, open &lt;cannot&gt; be drawn")
      expect(pageIn(where)).not.toContain("\u001b")
      expect(pageIn(where)).toContain('src="egui/trial/first-box.light.png"')
    },
    SLOW,
  )

  test(
    "names an example that a platform calls by another name in the output and on the page, and ends with 1",
    () => {
      const { "first-box": first, "second-box": second } = TWO
      const where = place({ flutter: trialPlatform({ "first-box": first, "other-box": second }) })
      const ran = compare(where, "trial")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      for (const fault of [
        "Flutter made no picture of trial, second-box in light.",
        "The web made no picture of trial, other-box in dark.",
      ]) {
        expect(ran.text).toContain(fault)
        expect(pageIn(where)).toContain(fault)
      }
    },
    SLOW,
  )

  test(
    "takes a gallery without any picture for one that broke down, but not when one page is asked for",
    () => {
      const where = place({ web: trialPlatform({}, { before: "return" }) })
      const ran = compare(where)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      expect(ran.text).toContain("The web broke down: it made no picture at all.")
      expect(compare(where, "trial").code).toBe(0)
    },
    SLOW,
  )

  test(
    "answers a page that no gallery has, and what is no page, with exit code 2",
    () => {
      const where = place()
      const ran = compare(where, "nothing-has-this")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 2 })
      expect(ran.text).toContain("no gallery has a page nothing-has-this")
      expect(existsSync(join(where, INDEX))).toBe(false)

      for (const args of [["Trial!"], ["trial", "other"]]) {
        const refused = compare(where, ...args)
        expect({ args, code: refused.code }).toEqual({ args, code: 2 })
        expect(refused.text).toContain("bun run compare [page]")
      }
    },
    SLOW,
  )

  test(
    "breaks off when the design is refused, because the page could not say what is missing",
    () => {
      const where = place({}, { "design/components/button.json": "{" }, ["design"])
      const ran = compare(where)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      expect(ran.text).toContain("design/components/button.json: is no JSON")
    },
    SLOW,
  )
})
