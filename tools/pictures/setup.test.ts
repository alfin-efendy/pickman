// What setup-linux.sh does with a system, tried with tools that only say how they were called.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const versions = JSON.parse(readFileSync(join(ROOT, "versions.json"), "utf8")) as Record<string, unknown>
const bun = `bun-${String(versions["bun"])}`
const flutter = `flutter-${String(versions["flutter"])}`

/** A folder of tools, as linux-env.sh names them, each of which only says how it was called. */
function toolsFolder() {
  const place = mkdtempSync(join(tmpdir(), "pickman-setup-"))
  const tool = (path: string, text: string) => {
    mkdirSync(join(place, path, ".."), { recursive: true })
    writeFileSync(join(place, path), `#!/bin/bash\n${text}\n`, { mode: 0o755 })
  }
  const says = `echo "$(basename "$0") $*" | head -n 1 | cut -c 1-60 >> "${place}/called"`
  tool(`${bun}/bun`, says)
  // It stands in front of the real one, and starts what it is given, as that one does.
  tool(`${bun}/sudo`, `${says}\nexec "$@"`)

  const setUp = (...given: string[]) => {
    writeFileSync(join(place, "called"), "")
    const ran = Bun.spawnSync(["bash", join(ROOT, "tools/pictures/setup-linux.sh"), ...given], {
      env: { ...process.env, PICKMAN: place },
    })
    const called = readFileSync(join(place, "called"), "utf8").trim().split("\n")
    return { code: ran.exitCode, text: `${ran.stdout}${ran.stderr}`, called }
  }
  return { place, tool, says, setUp }
}

// The script is for Linux, and the `bash` of Windows may be the one of WSL.
const onLinux = describe.skipIf(process.platform !== "linux")

onLinux("setup-linux.sh where all but the browsers is there", () => {
  let system: ReturnType<typeof toolsFolder>
  const setUp = (...given: string[]) => system.setUp(...given)
  beforeAll(() => {
    system = toolsFolder()
    system.tool(`${flutter}/bin/flutter`, system.says)
    mkdirSync(join(system.place, `playwright-${String(versions["playwright"])}`))
  })
  afterAll(() => rmSync(system.place, { recursive: true, force: true }))

  test("asks for the libraries of the system before it asks for a browser, when it is told to", () => {
    const { called } = setUp("--with-libraries")
    expect(called[0]).toStartWith("sudo env PATH=")
    expect(called.slice(1, 3)).toEqual([
      "bun x playwright install-deps chromium firefox webkit",
      "bun x playwright install chromium firefox webkit",
    ])
  })

  test("asks for no password without that word", () => {
    const { called } = setUp()
    expect(called[0]).toBe("bun x playwright install chromium firefox webkit")
    expect(called.join("\n")).not.toContain("sudo")
  })

  test("installs no browser when only Bun and Flutter are named", () => {
    const { code, called } = setUp("bun", "flutter")
    expect({ code, browsers: called.filter((line) => /playwright|sudo|bun -e/.test(line)) }).toEqual({
      code: 0,
      browsers: [],
    })
    expect(called).toContain("flutter --version")
  })

  test("asks for no library of a browser when no browser is named", () => {
    const { code, called } = setUp("--with-libraries", "bun", "flutter")
    expect({ code, sudo: called.some((line) => line.startsWith("sudo")) }).toEqual({ code: 0, sudo: false })
  })

  test("installs the browsers when they are named", () => {
    const { called } = setUp("browsers", "--with-libraries")
    expect(called).toContain("bun x playwright install chromium firefox webkit")
    expect(called.join("\n")).toContain("install-deps")
    expect(called.join("\n")).not.toContain("flutter")
  })

  test("names a word that it does not know, and changes nothing", () => {
    for (const given of [["--with-everything"], ["bun", "chromium"]]) {
      const { code, text, called } = setUp(...given)
      expect({ code, called }).toEqual({ code: 2, called: [""] })
      expect(text).toContain(given.at(-1)!)
    }
  })
})

onLinux("setup-linux.sh where only Bun is there", () => {
  let system: ReturnType<typeof toolsFolder>
  beforeAll(() => {
    system = toolsFolder()
    // Nothing is downloaded in a test: the one that asks is told that there is no network.
    system.tool(`${bun}/curl`, `${system.says}\nexit 1`)
  })
  afterAll(() => rmSync(system.place, { recursive: true, force: true }))

  test("downloads nothing when only Bun is named", () => {
    const { code, called } = system.setUp("bun")
    expect({ code, called }).toEqual({ code: 0, called: ["bun --version"] })
  })

  test("asks for Flutter when Flutter is named", () => {
    const { code, called } = system.setUp("flutter")
    expect(code).not.toBe(0)
    expect(called[0]).toStartWith("curl ")
  })
})
