// The types of every TypeScript file and every Svelte component, from the one tsconfig.json.
// tsc reads the types, svelte-check the diagnostics of a component that only Svelte knows. A
// warning of svelte-check is a note; an error of either is a failure that names the file, as long
// as git tracks that file. An error of no file, and a tool that breaks down, is always a failure.

import { BUN, brokeDownReason, notInstalled, start } from "../tool"
import type { Ran } from "../tool"
import { byTracked } from "../tracked"
import type { Finding, Reading } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

// svelte-check writes a Windows path with its backslashes doubled; tsc writes them single.
const forwardSlashes = (path: string) => path.replaceAll("\\\\", "/").replaceAll("\\", "/")

/** tsc writes "path(line,column): error TS0000: what" and indents what belongs to the line above. */
export function fromTsc(ran: Ran): Reading {
  const findings: Finding[] = []
  const failures: Failure[] = []
  let unread = false
  for (const line of ran.text.replaceAll("\r", "").split("\n")) {
    const said = /^(.+?)\((\d+),(\d+)\): error TS\d+: (.*)$/.exec(line)
    const ofNoFile = /^error (TS\d+: .*)$/.exec(line)
    if (said) {
      findings.push({
        file: forwardSlashes(said[1] as string),
        at: `${said[2]}:${said[3]}`,
        reason: said[4] as string,
      })
    } else if (ofNoFile) {
      failures.push({ place: "tsc", reason: ofNoFile[1] as string })
    } else if (/^\S/.test(line)) unread = true
  }
  if (ran.code !== 0 && (unread || findings.length + failures.length === 0)) {
    failures.push({ place: "tsc", reason: brokeDownReason("tsc --noEmit", ran) })
  }
  return { findings, failures }
}

/** svelte-check writes one line for each finding, and counts its errors in the last one. */
export function fromSvelteCheck(ran: Ran): Reading & { notes: string[] } {
  const findings: Finding[] = []
  const notes: string[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^\d+ (ERROR|WARNING) "(.+?)" (\d+):(\d+) "([\s\S]*)"$/.exec(line.trim())
    if (!said) continue
    const file = forwardSlashes(said[2] as string)
    const at = `${said[3]}:${said[4]}`
    if (said[1] === "ERROR") findings.push({ file, at, reason: said[5] as string })
    else notes.push(`${file}:${at}: ${said[5]}`)
  }
  const failures: Failure[] = []
  const counted = Number(/^\d+ COMPLETED \d+ FILES (\d+) ERRORS/m.exec(ran.text)?.[1] ?? -1)
  if (ran.code !== 0 && (findings.length === 0 || counted !== findings.length)) {
    failures.push({ place: "svelte-check", reason: brokeDownReason("svelte-check", ran) })
  }
  return { findings, failures, notes }
}

export function run(input: CheckInput): CheckResult {
  const missing = notInstalled(input.root, ["typescript", "svelte-check", "@sveltejs/ts-content-mapper"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  // --runExternalCode lets TypeScript 7 read .svelte files through @sveltejs/ts-content-mapper.
  const types = fromTsc(
    start([BUN, "x", "tsc", "--noEmit", "--runExternalCode", "--pretty", "false"], { cwd: input.root }),
  )
  const svelte = fromSvelteCheck(
    start([BUN, "x", "svelte-check", "--tsconfig", "./tsconfig.json", "--output", "machine"], {
      cwd: input.root,
    }),
  )
  const found = byTracked(input.root, [...types.findings, ...svelte.findings])
  return {
    failures: [...found.failures, ...types.failures, ...svelte.failures],
    notes: [...found.notes, ...svelte.notes],
  }
}
