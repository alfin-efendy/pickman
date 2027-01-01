// The command that installs jscpd and cargo-shear, with a stub for the download: its archives hold a
// script under the name of the tool, which says a version as the tool does.

import { afterEach, beforeEach, describe, expect, onTestFinished, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { Versions } from "../check/types"
import { testNeeding } from "../check/needs"
import { install, toolPath } from "./install"

const SYSTEMS = ["linux-x64", "windows-x64", "darwin-arm64"]
// A script is no program on Windows, so nothing there can start what the stub installs.
const onUnix = process.platform === "win32" ? test.skip : test
const withZip = process.platform === "win32" ? test.skip : testNeeding("zip")

let place = ""
let root = ""
const kept = { PICKMAN: process.env["PICKMAN"], HOME: process.env["HOME"] }

beforeEach(() => {
  place = mkdtempSync(join(tmpdir(), "pickman-install-"))
  root = join(place, "pickman")
  process.env["PICKMAN"] = root
})
afterEach(() => {
  for (const [name, value] of Object.entries(kept)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  rmSync(place, { recursive: true, force: true })
})

/** An archive, `.tar.gz` or `.zip` by its name, that holds one script under the name of a tool. */
function archive(name: string, tool: string, script: string): Uint8Array {
  const folder = mkdtempSync(join(place, "archive-"))
  writeFileSync(join(folder, tool), `#!/bin/sh\n${script}\n`, { mode: 0o755 })
  const command = name.endsWith(".zip") ? ["zip", "-q", name, tool] : ["tar", "-czf", name, tool]
  expect(Bun.spawnSync(command, { cwd: folder }).exitCode).toBe(0)
  return readFileSync(join(folder, name))
}

const sha256 = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex")

type Trial = { file?: string; script?: string; sha256?: string }

/** versions.json with the two tools, and a download that gives their archives and notes each address. */
function trial(given: { jscpd?: Trial; "cargo-shear"?: Trial } = {}) {
  const archives = new Map<string, Uint8Array>()
  const tools: Versions["tools"] = {}
  for (const [tool, version] of [
    ["jscpd", "5.5.0"],
    ["cargo-shear", "1.14.1"],
  ] as const) {
    const { file = `${tool}.tar.gz`, script = `echo ${tool} ${version}`, ...other } = given[tool] ?? {}
    const bytes = archive(file, tool, script)
    archives.set(file, bytes)
    const entry = { name: file, sha256: other.sha256 ?? sha256(bytes) }
    tools[tool] = { version, files: Object.fromEntries(SYSTEMS.map((system) => [system, entry])) }
  }
  const asked: string[] = []
  const said: string[] = []
  const versions = { tools } as Versions
  const download = async (url: string) => {
    asked.push(url)
    return archives.get(url.slice(url.lastIndexOf("/") + 1))!
  }
  const run = async (from = download) => ({
    code: await install(versions, from, (line) => said.push(line)),
    text: said.splice(0).join("\n"),
  })
  return { versions, asked, download, run }
}

/** Everything that stands below the folder of the tools. */
const standing = () => (existsSync(root) ? readdirSync(root, { recursive: true }).map(String).sort() : [])

describe("bun tools/quality/install.ts", () => {
  onUnix("installs both tools, each in a folder of its version, and says their versions", async () => {
    const { versions, asked, run } = trial()
    const { code, text } = await run()
    expect(code).toBe(0)
    expect(asked).toEqual([
      "https://github.com/kucherenko/jscpd/releases/download/v5.5.0/jscpd.tar.gz",
      "https://github.com/Boshen/cargo-shear/releases/download/v1.14.1/cargo-shear.tar.gz",
    ])
    expect(toolPath("jscpd", versions)).toBe(join(root, "jscpd-5.5.0", "jscpd"))
    expect(toolPath("cargo-shear", versions)).toBe(join(root, "cargo-shear-1.14.1", "cargo-shear"))
    expect(text).toContain("jscpd 5.5.0")
    expect(text).toContain("cargo-shear 1.14.1")
    expect(readdirSync(root).sort()).toEqual(["cargo-shear-1.14.1", "jscpd-5.5.0"])
  })

  onUnix("downloads nothing in a second run, and says the versions again", async () => {
    const { asked, run } = trial()
    await run()
    asked.length = 0
    const { code, text } = await run()
    expect({ code, asked }).toEqual({ code: 0, asked: [] })
    expect(text).toContain("jscpd 5.5.0")
    expect(text).toContain("cargo-shear 1.14.1")
  })

  test("ends with 1 for a download with another SHA-256, names the file and installs nothing", async () => {
    // The second of the two, so that the first one is whole when the fault is found.
    const { versions, run } = trial({ "cargo-shear": { sha256: "0".repeat(64) } })
    const { code, text } = await run()
    expect(code).toBe(1)
    expect(text).toContain("cargo-shear.tar.gz")
    expect(text).toContain("SHA-256")
    expect(toolPath("jscpd", versions)).toBeUndefined()
    expect(standing()).toEqual([])
  })

  // The first download is whole, so that one tool stands beside its place when the second breaks off.
  onUnix("leaves no half tool behind when a download is broken off", async () => {
    const { download, run } = trial()
    const { code, text } = await run(async (url) => {
      if (url.endsWith("jscpd.tar.gz")) return download(url)
      throw new Error("the connection was closed")
    })
    expect(code).toBe(1)
    expect(text).toContain("cargo-shear.tar.gz cannot be downloaded: the connection was closed")
    expect(standing()).toEqual([])
  })

  test("leaves no half tool behind when an archive cannot be unpacked", async () => {
    const broken = new TextEncoder().encode("no archive")
    const { run } = trial({ jscpd: { sha256: sha256(broken) } })
    const { code, text } = await run(async () => broken)
    expect(code).toBe(1)
    expect(text).toContain("jscpd.tar.gz")
    expect(standing()).toEqual([])
  })

  // A process of its own, which is ended while its second download is under way.
  onUnix("leaves no half tool behind when the run is ended from outside", async () => {
    const { versions } = trial()
    const first = join(place, "jscpd.tar.gz")
    const bytes = archive("jscpd.tar.gz", "jscpd", "echo jscpd 5.5.0")
    writeFileSync(first, bytes)
    for (const system of SYSTEMS) versions.tools["jscpd"]!.files[system]!.sha256 = sha256(bytes)
    const run = `
      import { install } from "./install"
      await install(${JSON.stringify(versions)}, async (url) => {
        if (url.endsWith("jscpd.tar.gz")) return Bun.file(${JSON.stringify(first)}).bytes()
        console.log("waits")
        await Bun.sleep(60_000)
        return new Uint8Array()
      })
    `
    // With the environment as it is now: without `env`, Bun gives a child the one it started with.
    const env = { ...process.env }
    const child = Bun.spawn([process.execPath, "-e", run], { cwd: import.meta.dir, env, stdout: "pipe" })
    onTestFinished(() => child.kill("SIGKILL"))
    let said = ""
    for await (const chunk of child.stdout) {
      said += new TextDecoder().decode(chunk)
      if (said.includes("waits")) break
    }
    // The first tool stands beside its place by now.
    expect(standing()).not.toEqual([])
    child.kill("SIGTERM")
    await child.exited
    expect(standing()).toEqual([])
  })

  onUnix("ends with 1 and installs nothing when a tool does not start", async () => {
    const { run } = trial({ "cargo-shear": { script: "exit 3" } })
    const { code, text } = await run()
    expect(code).toBe(1)
    expect(text).toContain("cargo-shear")
    expect(standing()).toEqual([])
  })

  withZip("unpacks a .zip as well as a .tar.gz", async () => {
    const { versions, run } = trial({ "cargo-shear": { file: "cargo-shear.zip" } })
    expect((await run()).code).toBe(0)
    expect(toolPath("cargo-shear", versions)).toBeDefined()
  })

  test("names the tool and the system when versions.json has no file for this one", async () => {
    const { versions, asked, run } = trial()
    versions.tools["jscpd"]!.files = {}
    const { code, text } = await run()
    expect({ code, asked }).toEqual({ code: 1, asked: [] })
    expect(text).toMatch(/no file of jscpd for \w+-\w+/)
  })
})

describe("toolPath", () => {
  const stand = (folder: string) => {
    mkdirSync(join(folder, "jscpd-5.5.0"), { recursive: true })
    const name = process.platform === "win32" ? "jscpd.exe" : "jscpd"
    writeFileSync(join(folder, "jscpd-5.5.0", name), "")
    return join(folder, "jscpd-5.5.0", name)
  }

  test("gives nothing for a tool that is missing, and for one of another version", () => {
    const { versions } = trial()
    expect(toolPath("jscpd", versions)).toBeUndefined()
    stand(root)
    versions.tools["jscpd"]!.version = "9.9.9"
    expect(toolPath("jscpd", versions)).toBeUndefined()
  })

  // linux-env.sh sets another HOME and exports PICKMAN, so the two shells agree by PICKMAN.
  test("follows PICKMAN, whatever HOME is", () => {
    const { versions } = trial()
    const installed = stand(root)
    process.env["HOME"] = join(root, "home")
    expect(toolPath("jscpd", versions)).toBe(installed)
  })

  // A process of its own, because Bun reads HOME once, when it starts.
  onUnix("looks in ~/.local/share/pickman without PICKMAN", () => {
    const { versions } = trial()
    const installed = stand(join(place, ".local", "share", "pickman"))
    const ask = `
      import { toolPath } from "./install"
      console.log(toolPath("jscpd", ${JSON.stringify(versions)}))
    `
    const { PICKMAN: _, ...env } = process.env
    const ran = Bun.spawnSync([process.execPath, "-e", ask], {
      cwd: import.meta.dir,
      env: { ...env, HOME: place },
    })
    expect(ran.stdout.toString().trim()).toBe(installed)
  })
})
