// The way from Windows into the Linux distribution of WSL, for the pictures that belong to Linux.
// tools/pictures/linux.sh does the work there; this file says what it is to copy and starts it.

import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { start } from "../check/tool"
import type { Ran } from "../check/tool"

/** The distribution of the user's machine that decision D71 names. */
export const DISTRIBUTION = "my-ubuntu"

const SET_UP = `wsl -d ${DISTRIBUTION} -- bash tools/pictures/setup-linux.sh`

/** Without it, what wsl.exe itself says comes in two bytes a letter. */
const environment = () => ({ ...process.env, WSL_UTF8: "1" }) as Record<string, string>

/** What `wsl --list --quiet` tells: nothing when the distribution is among the names, or what is missing. */
export function whatIsMissing(listed: Ran): string | undefined {
  const names = listed.out.split(/\r?\n/).map((name) => name.trim())
  if (listed.code === 0 && names.includes(DISTRIBUTION)) return undefined
  return `WSL has no distribution ${DISTRIBUTION} on this machine. Install it, then run \`${SET_UP}\`.`
}

/** Why this Windows cannot draw on Linux, or undefined when it can. */
export function whyNoLinux(): string | undefined {
  // Windows finds wsl.exe outside the PATH too, so the PATH is asked first.
  if (Bun.which("wsl.exe") === null) {
    return `WSL is not on the PATH of this machine. Install it with the distribution ${DISTRIBUTION}, then run \`${SET_UP}\`.`
  }
  return whatIsMissing(start(["wsl.exe", "--list", "--quiet"], { env: environment() }))
}

/** What no platform draws from: the accepted pictures, the specs with their mockups, and what a run made. */
const NO_SOURCE = /^(?:[^/]+\/gallery\/pictures|docs\/specs|build)\//

/** The files of the checkout that git tracks or would track, without those that are deleted. */
function sources(root: string): string[] {
  const ran = start(["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root })
  if (ran.code !== 0) throw new Error(`git ls-files gives no list of the sources: ${ran.text.trim()}`)
  const listed = new Set(ran.out.split("\0").filter((path) => path !== "" && !NO_SOURCE.test(path)))
  return [...listed].filter((path) => existsSync(join(root, path)))
}

/** Makes the pictures of a platform in the distribution and gives the exit code. */
export async function makeInLinux(
  root: string,
  platform: string,
  pages: string[],
  folder: string,
  scale: number,
  log: (line: string) => void,
): Promise<number> {
  const list = `${folder}.sources`
  mkdirSync(dirname(list), { recursive: true })
  writeFileSync(list, sources(root).join("\0") + "\0")
  // With forward slashes, because a backslash is no plain letter to every program in between.
  const [checkout, to, from] = [root, folder, list].map((path) => path.replaceAll("\\", "/"))
  const script = ["bash", "tools/pictures/linux.sh", checkout, platform, String(scale), to, from, ...pages]
  try {
    // A distribution that is stopped is started by this. The pipe to its standard input stays open as
    // long as this process lives, and linux.sh ends when it closes.
    const ran = Bun.spawn(["wsl.exe", "-d", DISTRIBUTION, "--cd", root, "--exec", ...(script as string[])], {
      env: environment(),
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    })
    await Promise.all([eachLine(ran.stdout, log), eachLine(ran.stderr, log)])
    const code = await ran.exited
    if (code === 3) log(`Install it with \`${SET_UP}\`.`)
    return code
  } finally {
    rmSync(list, { force: true })
  }
}

/** Hands on what a process says, a line at a time and while it says it. */
export async function eachLine(
  stream: ReadableStream<Uint8Array>,
  log: (line: string) => void,
): Promise<void> {
  const decoder = new TextDecoder()
  let rest = ""
  for await (const part of stream) {
    const lines = (rest + decoder.decode(part, { stream: true })).split(/\r?\n/)
    rest = lines.pop() ?? ""
    for (const line of lines) log(line)
  }
  if (rest !== "") log(rest)
}
