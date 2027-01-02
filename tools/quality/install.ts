#!/usr/bin/env bun
// Installs the tools of the gates that a person's machine needs too, jscpd and cargo-shear, in the
// versions of versions.json:
//
//   bun tools/quality/install.ts
//
// Each stands in a folder of its version below ~/.local/share/pickman, on Windows below
// %LOCALAPPDATA%\pickman, and below $PICKMAN where that is set, as linux-env.sh does. The PATH need
// not change, because the checks ask `toolPath`.

import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

import { brokeDownReason, start } from "../check/tool"
import type { Versions } from "../check/types"
import { readVersions } from "../check/versions"

/** Where the release of each tool stands that this command installs. */
const RELEASES = {
  jscpd: "https://github.com/kucherenko/jscpd/releases/download",
  "cargo-shear": "https://github.com/Boshen/cargo-shear/releases/download",
}

/** The tools that this command installs. The checks ask `toolPath` for them, and not the PATH. */
export const INSTALLED: string[] = Object.keys(RELEASES)

type Download = (url: string) => Promise<Uint8Array>

function toolsFolder(): string {
  const named = process.env["PICKMAN"]
  if (named) return named
  if (process.platform !== "win32") return join(homedir(), ".local", "share", "pickman")
  return join(process.env["LOCALAPPDATA"] ?? join(homedir(), "AppData", "Local"), "pickman")
}

const fileName = (tool: string) => (process.platform === "win32" ? `${tool}.exe` : tool)

/** The path of an installed tool in the version of versions.json, or nothing when it is missing. */
export function toolPath(name: string, versions: Versions): string | undefined {
  const version = versions.tools[name]?.version
  if (version === undefined) return undefined
  const path = join(toolsFolder(), `${name}-${version}`, fileName(name))
  return existsSync(path) ? path : undefined
}

async function overTheNetwork(url: string): Promise<Uint8Array> {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`the server answered ${answer.status}`)
  return new Uint8Array(await answer.arrayBuffer())
}

/** What the tool says of its version. It throws when the tool does not start. */
function versionOf(name: string, path: string): string {
  const ran = start([path, "--version"])
  if (ran.code !== 0) throw new Error(brokeDownReason(`${name} at ${path}`, ran))
  return ran.out.trim()
}

function unpack(archive: string, into: string): void {
  // The tar of Windows reads a .zip too, and the one of Git Bash, which may come first, does not.
  const tar =
    process.platform === "win32"
      ? join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "tar.exe")
      : "tar"
  const zip = archive.endsWith(".zip") && process.platform !== "win32"
  mkdirSync(into)
  const ran = start(zip ? ["unzip", "-q", archive, "-d", into] : [tar, "-xf", archive, "-C", into])
  if (ran.code !== 0) throw new Error(brokeDownReason(`unpacking ${archive}`, ran))
}

/** Downloads one tool, compares it with its SHA-256, unpacks it into `staging` and starts it there. */
async function fetchInto(
  staging: string,
  name: keyof typeof RELEASES,
  versions: Versions,
  download: Download,
  say: (line: string) => void,
): Promise<void> {
  const system = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`
  const tool = versions.tools[name]
  const file = tool?.files[system]
  if (!tool || !file) throw new Error(`versions.json has no file of ${name} for ${system}`)
  const url = `${RELEASES[name]}/v${tool.version}/${file.name}`
  say(`downloads ${url}`)
  const bytes = await download(url).catch((error: unknown) => {
    throw new Error(`${file.name} cannot be downloaded: ${error instanceof Error ? error.message : error}`)
  })
  const sha256 = new Bun.CryptoHasher("sha256").update(bytes).digest("hex")
  if (sha256 !== file.sha256) {
    throw new Error(`${file.name} has the SHA-256 ${sha256}, and versions.json asks for ${file.sha256}`)
  }
  const archive = join(staging, file.name)
  const folder = join(staging, `${name}-${tool.version}`)
  writeFileSync(archive, bytes)
  unpack(archive, folder)
  versionOf(name, join(folder, fileName(name)))
}

/**
 * Installs what is missing of the two tools and says the version of each. It gives the exit code.
 * Everything is downloaded and tried beside its place, and moved there only when all of it is whole.
 */
export async function install(
  versions: Versions,
  download: Download = overTheNetwork,
  say: (line: string) => void = console.log,
): Promise<number> {
  const names = Object.keys(RELEASES) as (keyof typeof RELEASES)[]
  const missing = names.filter((name) => toolPath(name, versions) === undefined)
  const root = toolsFolder()
  let staging: string | undefined
  const clear = () => {
    if (staging !== undefined) rmSync(staging, { recursive: true, force: true })
  }
  const breakOff = () => {
    clear()
    process.exit(1)
  }
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const
  for (const signal of signals) process.on(signal, breakOff)
  try {
    if (missing.length > 0) {
      mkdirSync(root, { recursive: true })
      // A folder of its own for each run, so that two runs do not take each other's files.
      staging = mkdtempSync(join(root, "install-"))
      for (const name of missing) await fetchInto(staging, name, versions, download, say)
      for (const name of missing) {
        const folder = `${name}-${versions.tools[name]!.version}`
        // A folder without its tool is what is left of an installation that somebody took apart.
        if (toolPath(name, versions) === undefined) {
          rmSync(join(root, folder), { recursive: true, force: true })
          renameSync(join(staging, folder), join(root, folder))
        }
      }
    }
    for (const name of names) {
      const path = toolPath(name, versions)!
      say(`${name}: ${versionOf(name, path)} in ${path}`)
    }
    return 0
  } catch (error) {
    say(error instanceof Error ? error.message : String(error))
    return 1
  } finally {
    clear()
    for (const signal of signals) process.off(signal, breakOff)
  }
}

if (import.meta.main) process.exit(await install(readVersions(join(import.meta.dir, "..", ".."))))
