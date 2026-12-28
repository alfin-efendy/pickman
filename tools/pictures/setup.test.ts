// What setup-linux.sh does with a system, tried with tools that only say how they were called.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const versions = JSON.parse(readFileSync(join(ROOT, "versions.json"), "utf8")) as Record<string, unknown>

// The script is for Linux, and the `bash` of Windows may be the one of WSL.
describe.skipIf(process.platform !== "linux")("setup-linux.sh where all but the browsers is there", () => {
  let place = ""
  beforeAll(() => {
    place = mkdtempSync(join(tmpdir(), "pickman-setup-"))
    const tool = (path: string, text: string) => {
      mkdirSync(join(place, path, ".."), { recursive: true })
      writeFileSync(join(place, path), `#!/bin/bash\n${text}\n`, { mode: 0o755 })
    }
    const says = `echo "$(basename "$0") $*" | head -n 1 | cut -c 1-60 >> "${place}/called"`
    const bun = `bun-${String(versions["bun"])}`
    tool(`${bun}/bun`, says)
    // It stands in front of the real one, and starts what it is given, as that one does.
    tool(`${bun}/sudo`, `${says}\nexec "$@"`)
    tool(`flutter-${String(versions["flutter"])}/bin/flutter`, "")
    mkdirSync(join(place, `playwright-${String(versions["playwright"])}`))
  })
  afterAll(() => rmSync(place, { recursive: true, force: true }))

  const setUp = (...given: string[]) => {
    writeFileSync(join(place, "called"), "")
    const ran = Bun.spawnSync(["bash", join(ROOT, "tools/pictures/setup-linux.sh"), ...given], {
      env: { ...process.env, PICKMAN: place },
    })
    const called = readFileSync(join(place, "called"), "utf8").trim().split("\n")
    return { code: ran.exitCode, text: `${ran.stdout}${ran.stderr}`, called }
  }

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

  test("names a word that it does not know, and changes nothing", () => {
    const { code, text, called } = setUp("--with-everything")
    expect({ code, called }).toEqual({ code: 2, called: [""] })
    expect(text).toContain("--with-everything")
  })
})
