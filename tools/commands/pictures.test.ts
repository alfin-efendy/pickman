import { afterEach, describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"

import { pathWithout, removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"
import { DISTRIBUTION, whyNoLinux } from "../pictures/linux"
import { decode } from "../pictures/png"
import { TWO, trialPlatform } from "../pictures/trial"

afterEach(removeSandboxes)

/** The platform whose pictures belong to the system of this test, and where its accepted ones stand. */
const HERE =
  process.platform === "win32"
    ? { platform: "egui", accepted: "rust/gallery/pictures", part: "rust", check: "45-rust-pictures.ts" }
    : { platform: "web", accepted: "web/gallery/pictures", part: "web", check: "26-web-pictures.ts" }

/** Of a test that makes pictures. Those of no platform belong to a Mac, so nothing is made there. */
const testHere = test.skipIf(process.platform === "darwin")

/** The trial platform with one colour of its eight numbers changed by one. */
const CHANGED = {
  ...TWO,
  "first-box": { ...TWO["first-box"], light: [201, 30, 30] as [number, number, number] },
}

const ALL = ["first-box.dark.png", "first-box.light.png", "second-box.dark.png", "second-box.light.png"].map(
  (name) => `trial/${name}`,
)

/** Every copy stands in a folder with spaces in its name, as a checkout may. */
const copyWith = (platform: string, source: string, checks?: string[]) =>
  sandbox({
    name: "pickman two words ",
    files: [".gitignore"],
    ...(checks === undefined ? {} : { checks }),
    write: { [`tools/pictures/${platform}.ts`]: source },
    git: true,
  })

const place = (source = trialPlatform(TWO)) => copyWith(HERE.platform, source)

const redraw = (where: string, source: string) =>
  writeFileSync(join(where, "tools", "pictures", `${HERE.platform}.ts`), source)

const pictures = (where: string, ...args: string[]) =>
  runIn(where, ["bun", "run", "pictures", HERE.platform, ...args])

/** Every file below a folder of a copy, with forward slashes and in order. */
function filesOf(where: string, folder: string): string[] {
  const root = join(where, folder)
  if (!existsSync(root)) return []
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(root.length + 1)
        .replaceAll("\\", "/"),
    )
    .sort()
}

/** The colour of the first pixel of a picture. */
const colorOf = (where: string, path: string) => [...decode(readFileSync(join(where, path))).data.slice(0, 3)]

describe("bun run pictures", () => {
  testHere(
    "names each picture that is new, ends with exit code 1 and accepts nothing by itself",
    () => {
      const where = place()
      const ran = pictures(where)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      for (const picture of ALL) expect(ran.text).toMatch(new RegExp(`new +${picture}`))
      expect(filesOf(where, HERE.accepted)).toEqual([])
    },
    SLOW,
  )

  testHere(
    "after --accept the new pictures are the accepted ones, in scale 1, and the next run ends with 0",
    () => {
      const where = place()
      const accepting = pictures(where, "--accept")
      expect({ code: accepting.code, text: accepting.text }).toMatchObject({ code: 0 })
      expect(filesOf(where, HERE.accepted)).toEqual(ALL)
      expect(decode(readFileSync(join(where, HERE.accepted, "trial", "first-box.light.png")))).toMatchObject({
        width: 4,
        height: 2,
      })
      const again = pictures(where)
      expect({ code: again.code, text: again.text }).toMatchObject({ code: 0 })
      expect(ALL.filter((picture) => again.text.includes(picture))).toEqual([])
    },
    SLOW,
  )

  testHere(
    "names the one picture whose colour changed, and lays the new, the accepted and the difference down",
    () => {
      const where = place()
      pictures(where, "--accept")
      redraw(where, trialPlatform(CHANGED))
      const ran = pictures(where)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 1 })
      expect(ran.text).toMatch(/differs +trial\/first-box\.light\.png/)
      expect(ALL.filter((picture) => ran.text.includes(picture))).toEqual(["trial/first-box.light.png"])

      const build = `build/pictures/${HERE.platform}`
      expect(colorOf(where, `${build}/new/trial/first-box.light.png`)).toEqual([201, 30, 30])
      expect(colorOf(where, `${build}/accepted/trial/first-box.light.png`)).toEqual([200, 30, 30])
      expect(colorOf(where, `${build}/difference/trial/first-box.light.png`)).toEqual([255, 0, 255])
      expect(filesOf(where, `${build}/difference`)).toEqual(["trial/first-box.light.png"])
      expect(colorOf(where, `${HERE.accepted}/trial/first-box.light.png`)).toEqual([200, 30, 30])
    },
    SLOW,
  )

  testHere(
    "a picture without an example is left over, and --accept deletes it and takes the changed ones in",
    () => {
      const where = place()
      pictures(where, "--accept")
      redraw(where, trialPlatform({ "first-box": CHANGED["first-box"] }))
      const ran = pictures(where)
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/left over +trial\/second-box\.dark\.png/)
      expect(ran.text).toMatch(/left over +trial\/second-box\.light\.png/)

      expect(pictures(where, "--accept").code).toBe(0)
      expect(filesOf(where, HERE.accepted)).toEqual(["trial/first-box.dark.png", "trial/first-box.light.png"])
      expect(colorOf(where, `${HERE.accepted}/trial/first-box.light.png`)).toEqual([201, 30, 30])
      expect(pictures(where).code).toBe(0)
    },
    SLOW,
  )

  testHere(
    "with a page behind it, the pictures of the other pages stay out of it",
    () => {
      const where = place()
      pictures(where, "--accept")
      const other = join(where, HERE.accepted, "other", "box.light.png")
      mkdirSync(join(other, ".."), { recursive: true })
      copyFileSync(join(where, HERE.accepted, "trial", "first-box.light.png"), other)
      expect(pictures(where, "trial").code).toBe(0)
      expect(pictures(where, "trial", "--accept").code).toBe(0)
      expect(existsSync(other)).toBe(true)
      expect(pictures(where).text).toMatch(/left over +other\/box\.light\.png/)
    },
    SLOW,
  )

  testHere(
    "a page the gallery does not have is named, and is no success",
    () => {
      const ran = pictures(place(), "nowhere")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("no picture of the page nowhere")
    },
    SLOW,
  )

  testHere(
    "a run that breaks down leaves the accepted pictures as they were, also with --accept",
    () => {
      const where = place()
      pictures(where, "--accept")
      redraw(where, trialPlatform(CHANGED, { after: 'throw new Error("the trial broke down")' }))
      const ran = pictures(where, "--accept")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("the trial broke down")
      expect(filesOf(where, HERE.accepted)).toEqual(ALL)
      expect(colorOf(where, `${HERE.accepted}/trial/first-box.light.png`)).toEqual([200, 30, 30])
    },
    SLOW,
  )

  testHere(
    "a platform that makes no picture at all fails, so --accept never empties the accepted ones",
    () => {
      const where = place()
      pictures(where, "--accept")
      redraw(where, trialPlatform({}))
      expect(pictures(where, "--accept").code).toBe(1)
      expect(filesOf(where, HERE.accepted)).toEqual(ALL)
    },
    SLOW,
  )

  testHere(
    "a picture under another name than <page>/<example>.<mode>.png is refused",
    () => {
      const ran = pictures(place(trialPlatform({ "First Box": TWO["first-box"] })), "--accept")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("trial/First Box.light.png")
    },
    SLOW,
  )

  testHere(
    "a new picture that cannot be read is refused by its name, beside the others, and nothing is accepted",
    () => {
      const where = place()
      pictures(where, "--accept")
      // One of the two has an accepted picture beside it and the other has none.
      const after = `for (const name of ["second-box.light.png", "third-box.dark.png"])
    writeFileSync(join(folder, "trial", name), "broken")`
      redraw(where, trialPlatform(CHANGED, { after }))
      for (const args of [[], ["--accept"], ["trial", "--accept"]]) {
        const ran = pictures(where, ...args)
        expect({ args, code: ran.code, text: ran.text }).toMatchObject({ args, code: 1 })
        expect(ran.text).toMatch(/unreadable +trial\/second-box\.light\.png: .*no PNG/)
        expect(ran.text).toMatch(/unreadable +trial\/third-box\.dark\.png: .*no PNG/)
        expect(ran.text).toMatch(/differs +trial\/first-box\.light\.png/)
        expect(filesOf(where, HERE.accepted)).toEqual(ALL)
        expect(colorOf(where, `${HERE.accepted}/trial/first-box.light.png`)).toEqual([200, 30, 30])
      }
    },
    SLOW,
  )

  testHere(
    "an accepted picture that cannot be read is named, also when only another page is asked for",
    () => {
      const where = place()
      pictures(where, "--accept")
      const sound = readFileSync(join(where, HERE.accepted, "trial", "second-box.dark.png"))
      mkdirSync(join(where, HERE.accepted, "other"))
      for (const broken of ["trial/second-box.dark.png", "other/box.light.png"])
        writeFileSync(join(where, HERE.accepted, broken), "a conflict")
      for (const args of [[], ["trial"]]) {
        const ran = pictures(where, ...args)
        expect({ args, code: ran.code, text: ran.text }).toMatchObject({ args, code: 1 })
        expect(ran.text).toMatch(/trial\/second-box\.dark\.png: .*cannot be read/)
        expect(ran.text).toContain("other/box.light.png: ")
      }

      writeFileSync(join(where, HERE.accepted, "trial", "second-box.dark.png"), sound)
      for (const args of [["trial"], ["trial", "--accept"]]) {
        const ran = pictures(where, ...args)
        expect({ args, code: ran.code, text: ran.text }).toMatchObject({ args, code: 1 })
        expect(ran.text).toMatch(/unreadable +other\/box\.light\.png: .*cannot be read/)
      }

      writeFileSync(join(where, HERE.accepted, "trial", "second-box.dark.png"), "a conflict")
      expect(pictures(where, "--accept").code).toBe(0)
      expect(filesOf(where, HERE.accepted)).toEqual(ALL)
      expect(pictures(where, "trial").code).toBe(0)
    },
    SLOW,
  )

  testHere(
    "a second run in the same checkout waits for the first, and both make their pictures",
    () => twoInOneCheckout(HERE.platform),
    SLOW,
  )

  testHere(
    "bun run check waits for the command in the same checkout, and then compares its own pictures",
    async () => {
      const where = copyWith(HERE.platform, trialPlatform(TWO), [HERE.check])
      const go = join(where, "go.txt")
      redraw(where, trialPlatform(TWO, { after: untilTold(go) }))
      const command = startPictures(HERE.platform, where, "--accept")
      await command.said("the trial draws")
      redraw(where, trialPlatform(TWO))
      const check = Bun.spawn(["bun", "run", "check", HERE.part], { cwd: where, stdout: "pipe" })
      const text = new Response(check.stdout).text()
      // The check says nothing until it ends, so it is given the time to end too early.
      await Promise.race([check.exited, Bun.sleep(4000)])
      writeFileSync(go, "")
      expect(await command.ended()).toMatchObject({ code: 0 })
      expect({ code: await check.exited, text: await text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "no platform, no choice of the command or a page too many is answered with exit code 2",
    () => {
      const where = place()
      const here = HERE.platform
      for (const args of [[], ["nowhere"], [here, "--acept"], [here, "a", "b"], [here, "../trial"]]) {
        const ran = runIn(where, ["bun", "run", "pictures", ...args])
        const told = ran.text.includes("bun run pictures <web|flutter|egui> [page] [--accept]")
        expect({ args, code: ran.code, told }).toEqual({ args, code: 2, told: true })
      }
    },
    SLOW,
  )

  test(
    "a platform without a file answers Not built yet. with exit code 2",
    () => {
      const where = place()
      rmSync(join(where, "tools", "pictures", `${HERE.platform}.ts`))
      const ran = pictures(where)
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("Not built yet.")
      expect(ran.text).toContain(`tools/pictures/${HERE.platform}.ts`)
    },
    SLOW,
  )
})

/** The tests that need the distribution show as skipped without it, under a name that says so. */
const noLinux = process.platform === "win32" ? whyNoLinux() : "this system is no Windows"
const testInLinux = (name: string, body: () => void | Promise<void>) =>
  noLinux === undefined
    ? test(name, body, SLOW)
    : // A skip is the point: without the distribution the test shows under a name that says so.
      // eslint-disable-next-line bun:test/no-disabled-tests
      test.skip(`${name} (${DISTRIBUTION} is not set up here)`, body, SLOW)

/** A path of Windows as the distribution sees it. */
const inLinux = (path: string) =>
  path.replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, drive: string) => `/mnt/${drive.toLowerCase()}`)

/** Whether the platform of a checkout is at work in the distribution. */
function drawsInLinux(where: string): boolean {
  // linux.sh names the copy of a checkout after its path, and the platform is given a folder in it.
  const copy = createHash("sha256").update(inLinux(where)).digest("hex").slice(0, 16)
  const seen = ["wsl.exe", "-d", DISTRIBUTION, "--exec", "pgrep", "-f", `checkouts/${copy}/pictures`]
  return runIn(where, seen).code === 0
}

/** Starts the command and gives what it has said so far, so that a test can wait for a line. */
const startPictures = (platform: string, where: string, ...args: string[]) =>
  startIn(where, ["bun", "run", "pictures", platform, ...args])

/** The same for the web, started inside the distribution, in a checkout that stands on Windows. */
const startInside = (where: string) => {
  const line = ". tools/pictures/linux-env.sh && exec bun run pictures web"
  return startIn(where, ["wsl.exe", "-d", DISTRIBUTION, "--cd", where, "--exec", "bash", "-c", line])
}

function startIn(where: string, command: string[]) {
  const ran = Bun.spawn(command, {
    cwd: where,
    stdout: "pipe",
    stderr: "pipe",
  })
  const heard = { text: "" }
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder()
    for await (const part of stream) heard.text += decoder.decode(part, { stream: true })
  }
  const all = Promise.all([read(ran.stdout), read(ran.stderr)])
  return {
    ran,
    heard,
    said: async (words: string) => {
      while (!heard.text.includes(words)) {
        if (ran.exitCode !== null) throw new Error(`it ended without saying "${words}": ${heard.text}`)
        await Bun.sleep(50)
      }
    },
    ended: async () => {
      const code = await ran.exited
      await all
      return { code, text: heard.text }
    },
  }
}

/** Code for the trial platform: it says that it draws, and goes on once a file stands in the checkout. */
const untilTold = (file: string) =>
  `console.log("the trial draws")
  for (let turn = 0; turn < 1200 && !existsSync(${JSON.stringify(file)}); turn++) await Bun.sleep(100)`

/** Every page and then one page, in one checkout whose sources change between the two starts. */
async function twoInOneCheckout(platform: string): Promise<void> {
  const where = copyWith(platform, trialPlatform(TWO))
  const source = join(where, "tools", "pictures", `${platform}.ts`)
  const go = join(where, "go.txt")
  const seen = platform === "web" && process.platform === "win32" ? inLinux(go) : go
  writeFileSync(source, trialPlatform(TWO, { after: untilTold(seen) }))
  const first = startPictures(platform, where, "--accept")
  await first.said("the trial draws")
  writeFileSync(source, trialPlatform(CHANGED))
  const second = startPictures(platform, where, "trial", "--accept")
  await second.said("waits for")
  writeFileSync(go, "")

  const ends = await Promise.all([first.ended(), second.ended()])
  expect(ends).toMatchObject([{ code: 0 }, { code: 0 }])
  // The first one accepted its four pictures before the second one compared its own with them.
  for (const picture of ALL) expect(ends[0]?.text).toMatch(new RegExp(`new +${picture}`))
  expect(ends[1]?.text).toMatch(/differs +trial\/first-box\.light\.png/)
  expect(ALL.filter((picture) => ends[1]?.text.includes(picture))).toEqual(["trial/first-box.light.png"])
}

describe("bun run pictures web, on Windows", () => {
  testInLinux(
    "a second checkout waits for the first, and each gets the pictures of its own sources",
    async () => {
      // The first one draws until the second one has said that it waits.
      const first = copyWith("web", trialPlatform(TWO))
      const go = join(first, "go.txt")
      writeFileSync(
        join(first, "tools", "pictures", "web.ts"),
        trialPlatform(TWO, { before: untilTold(inLinux(go)) }),
      )
      const second = copyWith("web", trialPlatform(CHANGED))

      const one = startPictures("web", first, "--accept")
      await one.said("the trial draws")
      const two = startPictures("web", second, "--accept")
      await two.said("waits for")
      await two.said(first.replaceAll("\\", "/"))
      writeFileSync(go, "")

      const ends = await Promise.all([one.ended(), two.ended()])
      expect(ends).toMatchObject([{ code: 0 }, { code: 0 }])
      expect(ends[0]?.text).not.toContain(second.replaceAll("\\", "/"))
      for (const [where, color] of [
        [first, [200, 30, 30]],
        [second, [201, 30, 30]],
      ] as const) {
        expect(filesOf(where, "web/gallery/pictures")).toEqual(ALL)
        expect(colorOf(where, "web/gallery/pictures/trial/first-box.light.png")).toEqual([...color])
      }
    },
  )

  testInLinux("a second run in the same checkout waits for the first, and both make their pictures", () =>
    twoInOneCheckout("web"),
  )

  for (const order of ["Windows first", "the distribution first"]) {
    testInLinux(
      `a run from inside the distribution takes turns with one from Windows, ${order}`,
      async () => {
        const where = copyWith("web", trialPlatform(TWO))
        expect(await startPictures("web", where, "--accept").ended()).toMatchObject({ code: 0 })
        const source = join(where, "tools", "pictures", "web.ts")
        const go = join(where, "go.txt")
        const fromWindows = () => startPictures("web", where)
        const fromInside = () => startInside(where)
        const [one, two] = order === "Windows first" ? [fromWindows, fromInside] : [fromInside, fromWindows]

        // Its pictures are laid down already when the other one starts.
        writeFileSync(source, trialPlatform(TWO, { after: untilTold(inLinux(go)) }))
        const first = one()
        await first.said("the trial draws")
        writeFileSync(source, trialPlatform(CHANGED))
        const second = two()
        await second.said("waits for")
        writeFileSync(go, "")

        const ends = await Promise.all([first.ended(), second.ended()])
        expect(ends).toMatchObject([{ code: 0 }, { code: 1 }])
        expect(ends[1]?.text).toMatch(/differs +trial\/first-box\.light\.png/)
        expect(ALL.filter((picture) => ends[1]?.text.includes(picture))).toEqual([
          "trial/first-box.light.png",
        ])
      },
    )
  }

  testInLinux("a run that is killed leaves the accepted pictures and gives its turn back", async () => {
    const where = copyWith("web", trialPlatform(TWO))
    expect(await startPictures("web", where, "--accept").ended()).toMatchObject({ code: 0 })

    // Nothing ever tells this one to go on, so it draws until it is ended.
    const platform = join(where, "tools", "pictures", "web.ts")
    writeFileSync(platform, trialPlatform(CHANGED, { before: untilTold(inLinux(join(where, "never.txt"))) }))
    const broken = startPictures("web", where, "--accept")
    await broken.said("the trial draws")
    expect(drawsInLinux(where)).toBe(true)
    // `bun run` starts the command as a process of its own; the whole tree goes, as with a closed window.
    Bun.spawnSync(["taskkill", "/T", "/F", "/PID", String(broken.ran.pid)])
    await broken.ended()
    expect(filesOf(where, "web/gallery/pictures")).toEqual(ALL)
    expect(colorOf(where, "web/gallery/pictures/trial/first-box.light.png")).toEqual([200, 30, 30])

    for (let turn = 0; turn < 40 && drawsInLinux(where); turn++) await Bun.sleep(500)
    expect(drawsInLinux(where)).toBe(false)
    writeFileSync(platform, trialPlatform(TWO))
    expect(await startPictures("web", where).ended()).toMatchObject({ code: 0 })
  })

  testInLinux("a file that is gone from the checkout is gone from the next run too", async () => {
    const read = `const found = existsSync("design/extra.json") ? "stands" : "is gone"
  console.log("the extra file " + found)`
    const where = copyWith("web", trialPlatform(TWO, { before: read }))
    mkdirSync(join(where, "design"))
    writeFileSync(join(where, "design", "extra.json"), "{}\n")
    expect((await startPictures("web", where).ended()).text).toContain("the extra file stands")
    rmSync(join(where, "design", "extra.json"))
    expect((await startPictures("web", where).ended()).text).toContain("the extra file is gone")
  })

  testInLinux("a platform finds the packages of bun.lock and a browser that draws", async () => {
    const source = `import { mkdirSync } from "node:fs"
import { join } from "node:path"

import { chromium } from "@playwright/test"

export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  void pages
  mkdirSync(join(folder, "trial"), { recursive: true })
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 20, height: 10 }, deviceScaleFactor: scale })
  await page.setContent("<body style='margin: 0; background: rgb(12, 34, 56)'></body>")
  await page.screenshot({ path: join(folder, "trial", "sheet.light.png") })
  await browser.close()
}
`
    const where = sandbox({
      name: "pickman two words ",
      files: [".gitignore", "bun.lock", "web/svelte/package.json", "web/gallery/package.json"],
      write: { "tools/pictures/web.ts": source },
      git: true,
    })
    expect(await startPictures("web", where, "--accept").ended()).toMatchObject({ code: 0 })
    expect(colorOf(where, "web/gallery/pictures/trial/sheet.light.png")).toEqual([12, 34, 56])
  })

  test.skipIf(process.platform !== "win32")(
    "without WSL it says what is missing and what it was needed for",
    () => {
      const where = copyWith("web", trialPlatform(TWO))
      const ran = runIn(where, ["bun", "run", "pictures", "web"], pathWithout("wsl"))
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("WSL")
      expect(ran.text).toContain(DISTRIBUTION)
      expect(ran.text).toContain("the pictures of the web")
    },
    SLOW,
  )
})
