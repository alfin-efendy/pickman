// What the three applications have in common: what each is given, what it gives back, and how it starts
// a tool.

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { start } from "../check/tool"
import type { Comparison } from "./lists"
import { environment } from "./source"
import type { Source } from "./source"

export type Job = {
  source: Source
  /** The sources of the application, in the repository. */
  sources: string
  /** A folder outside the repository that this application has for itself. It is not there yet. */
  folder: string
  say: (line: string) => void
}

export type Built = {
  /** How a person opens the application, in its folder. */
  open: string
  comparisons: Comparison[]
}

export function write(folder: string, path: string, text: string): void {
  const file = join(folder, ...path.split("/"))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

/** Starts a tool, waits for it and gives what it wrote. Any other end than 0 is thrown, with its words. */
export function step(command: string[], cwd: string, env: Record<string, string> = {}): string {
  const ran = start(command, { cwd, env: { ...environment(), ...env } })
  if (ran.code === 0) return ran.out
  const said = ran.missing ? "it is not on the PATH" : ran.text.trim().split("\n").slice(-60).join("\n")
  throw new Error(`\`${command.join(" ")}\` in ${cwd} ended with ${ran.code ?? "no exit code"}:\n${said}`)
}

/** Opens a program with `--close`. It has to draw its window and to go by itself within a minute. */
export function opens(program: string, cwd: string): void {
  const ran = Bun.spawnSync([program, "--close"], { cwd, timeout: 60_000, stdio: ["ignore", "pipe", "pipe"] })
  if (ran.exitCode === 0 && !ran.exitedDueToTimeout) return
  const end = ran.exitedDueToTimeout
    ? "did not close its window within a minute"
    : `ended with ${ran.exitCode}`
  throw new Error(`${program} --close ${end}:\n${ran.stderr.toString().trim()}`)
}
