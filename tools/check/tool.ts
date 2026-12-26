// Starting a development tool, for the checks that need one.
// A tool that is not on the PATH is a failure that names it; a tool that starts and breaks down is
// a failure too, never a part left out.

import { existsSync } from "node:fs"
import { join } from "node:path"

import type { Failure } from "./types"

export type Ran = {
  /** The exit code, or null when the tool never started. */
  code: number | null
  out: string
  err: string
  /** Both streams, because a tool writes its reasons to either of them. */
  text: string
  /** The tool is not on the PATH of this machine. */
  missing: boolean
}

/**
 * The Bun that runs this check, by its own path. A check starts it that way rather than by its
 * name, because the folder of Bun need not stand on the PATH: on the user's machine it lies inside
 * the folder of Node, which R3 asks the check to work without.
 */
export const BUN = process.execPath

/** On Windows the tools of Flutter and of npm are batch files: `flutter` is `flutter.bat`. */
export function executable(tool: string): string {
  if (process.platform !== "win32") return tool
  return ["flutter", "dart"].includes(tool) ? `${tool}.bat` : tool
}

export type StartOptions = { cwd?: string; env?: Record<string, string>; stdin?: "ignore" }

/** Starts a tool and waits for it. It throws nothing: every outcome stands in what it gives back. */
export function start(command: string[], options: StartOptions = {}): Ran {
  const [tool, ...args] = command
  if (options.cwd !== undefined && !existsSync(options.cwd)) {
    // Else the system refuses the start, and the tool would look as if it were not installed.
    const reason = `the folder ${options.cwd} does not stand, so ${tool} was not started there`
    return { code: null, out: "", err: reason, text: reason, missing: false }
  }
  try {
    const result = Bun.spawnSync([executable(tool as string), ...args], {
      cwd: options.cwd,
      env: options.env,
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
    })
    const decode = new TextDecoder()
    const out = decode.decode(result.stdout)
    const err = decode.decode(result.stderr)
    return { code: result.exitCode, out, err, text: out + err, missing: false }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    // Bun refuses to start what it cannot find; nothing else is reported this way.
    const missing = /ENOENT|not found|No such file/i.test(reason)
    return { code: null, out: "", err: reason, text: reason, missing }
  }
}

/**
 * The packages of node_modules that are not installed, by their names. A check asks first, so that
 * a checkout whose dependencies are missing is told to install them, rather than being shown what
 * a tool said when it could not find itself.
 */
export function notInstalled(root: string, packages: string[]): Failure[] {
  return packages
    .filter((name) => !existsSync(join(root, "node_modules", ...name.split("/"))))
    .map((name) => ({
      place: `node_modules/${name}`,
      reason: `${name} is not installed. Run \`bun install\`.`,
    }))
}

/** The one line that says a tool is not there, for a failure of any part. */
export function missingReason(name: string, version: string): string {
  return `${name} is not on the PATH. versions.json asks for ${name} ${version}; install it or add it to the PATH.`
}

/** The one line that says a tool broke down, so that no reason is ever empty. */
export function brokeDownReason(what: string, ran: Ran): string {
  // The last lines, because a tool greets at the beginning and says what went wrong at the end.
  const lines = ran.text
    .replaceAll("\r", "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
  const said = lines.slice(-12).join(" / ")
  return `${what} ended with ${ran.code === null ? "no exit code" : ran.code}: ${said === "" ? "it printed nothing" : said}`
}

/** The first group of a pattern in the output of a tool, or undefined when it says nothing of it. */
export function found(ran: Ran, pattern: RegExp): string | undefined {
  return pattern.exec(ran.text)?.[1]
}
