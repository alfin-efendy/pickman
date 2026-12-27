import { afterEach, describe, expect, test } from "bun:test"
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { pathWithout, removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const phone = { id: "R58N", name: "SM A525F", targetPlatform: "android-arm64" }
const emulator = { id: "emulator-5554", name: "sdk gphone64 x86 64", targetPlatform: "android-x64" }
const windows = { id: "windows", name: "Windows", targetPlatform: "windows-x64" }

/**
 * `bun run gallery flutter` in a copy, on a machine whose Flutter only writes down what it is asked
 * and knows these devices. What it was asked stands in `asked`, without the question for devices.
 */
function gallery(args: string[], devices: object[] = [windows]) {
  const where = sandbox({ write: { "flutter/gallery/pubspec.yaml": "name: pickman_gallery\n" } })
  const tools = join(where, "fake")
  mkdirSync(tools)
  writeFileSync(join(tools, "devices.json"), JSON.stringify(devices))
  writeFileSync(
    join(tools, "flutter.bat"),
    [
      "@echo off",
      'if "%1"=="devices" (type "%~dp0devices.json") else (cd> "%~dp0where.txt" & echo %*> "%~dp0asked.txt")',
      "",
    ].join("\r\n"),
  )
  writeFileSync(
    join(tools, "flutter"),
    [
      "#!/bin/sh",
      'here=$(dirname "$0")',
      'if [ "$1" = devices ]; then cat "$here/devices.json"; else pwd > "$here/where.txt"; echo "$@" > "$here/asked.txt"; fi',
      "",
    ].join("\n"),
  )
  chmodSync(join(tools, "flutter"), 0o755)

  const env = pathWithout("flutter")
  env["PATH"] = `${tools}${process.platform === "win32" ? ";" : ":"}${env["PATH"]}`
  const ran = runIn(where, ["bun", "run", "gallery", "flutter", ...args], env)
  const read = (name: string) =>
    existsSync(join(tools, name)) ? readFileSync(join(tools, name), "utf8").trim() : undefined
  return { ...ran, asked: read("asked.txt"), where: read("where.txt")?.replaceAll("\\", "/") }
}

describe("bun run gallery flutter", () => {
  test(
    "opens the page as a Windows window, with its three switches set",
    () => {
      const ran = gallery(["tokens", "--mode", "dark", "--accent", "violet", "--motion", "reduced"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.asked).toBe(
        "run -d windows --dart-define page=tokens --dart-define mode=dark --dart-define accent=violet --dart-define motion=reduced",
      )
      expect(ran.where).toEndWith("/flutter/gallery")
    },
    SLOW,
  )

  test(
    "without a page and a choice it says nothing of them",
    () => {
      expect(gallery([]).asked).toBe("run -d windows")
    },
    SLOW,
  )

  test(
    "with --device it opens on the Android device that is connected",
    () => {
      const ran = gallery(["motion", "--device", "phone"], [windows, phone])
      expect({ code: ran.code, asked: ran.asked }).toEqual({
        code: 0,
        asked: "run -d R58N --dart-define page=motion",
      })
    },
    SLOW,
  )

  test(
    "with several Android devices it takes the one that is named, and else asks which",
    () => {
      expect(gallery(["--device", "emulator-5554"], [phone, emulator]).asked).toBe("run -d emulator-5554")
      expect(gallery(["--device", "sm a525f"], [phone, emulator]).asked).toBe("run -d R58N")
      const ran = gallery(["--device", "phone"], [phone, emulator])
      expect({ code: ran.code, asked: ran.asked }).toEqual({ code: 1, asked: undefined })
      expect(ran.text).toContain("R58N")
      expect(ran.text).toContain("emulator-5554")
    },
    SLOW,
  )

  test(
    "without an Android device it says so and opens nothing",
    () => {
      const ran = gallery(["--device", "phone"], [windows])
      expect({ code: ran.code, asked: ran.asked }).toEqual({ code: 1, asked: undefined })
      expect(ran.text).toContain("No Android device is connected")
    },
    SLOW,
  )

  test(
    "a mode or a motion that does not exist is refused, with the ones that do",
    () => {
      const mode = gallery(["--mode", "dusk"])
      expect({ code: mode.code, asked: mode.asked }).toEqual({ code: 2, asked: undefined })
      expect(mode.text).toContain("dusk is no mode. The modes are system, light, dark.")
      const motion = gallery(["--motion", "none"])
      expect({ code: motion.code, asked: motion.asked }).toEqual({ code: 2, asked: undefined })
      expect(motion.text).toContain("none is no motion. The motions are system, reduced.")
    },
    SLOW,
  )

  test(
    "a machine without Flutter is told that it is missing",
    () => {
      const where = sandbox({ write: { "flutter/gallery/pubspec.yaml": "name: pickman_gallery\n" } })
      for (const args of [[], ["--device", "phone"]]) {
        const ran = runIn(where, ["bun", "run", "gallery", "flutter", ...args], pathWithout("flutter"))
        expect({ args, code: ran.code }).toEqual({ args, code: 1 })
        expect(ran.text).toContain("Flutter is not on the PATH")
      }
    },
    SLOW,
  )
})
