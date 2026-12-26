// The types of every TypeScript file and every Svelte component, from the one tsconfig.json.
// tsc reads the types, svelte-check the diagnostics of a component that only Svelte knows. A
// warning of svelte-check is a note; an error of either is a failure that names the file.

import { BUN, brokeDownReason, notInstalled, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

// svelte-check writes a Windows path with its backslashes doubled; tsc writes them single.
const forwardSlashes = (path: string) => path.replaceAll("\\\\", "/").replaceAll("\\", "/")

export function run(input: CheckInput): CheckResult {
  const missing = notInstalled(input.root, ["typescript", "svelte-check", "@sveltejs/ts-content-mapper"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const failures: Failure[] = []
  const notes: string[] = []

  // --runExternalCode lets TypeScript 7 read .svelte files through @sveltejs/ts-content-mapper.
  const types = start([BUN, "x", "tsc", "--noEmit", "--runExternalCode", "--pretty", "false"], {
    cwd: input.root,
  })
  if (types.missing) {
    failures.push({ place: "tsc", reason: "TypeScript is not installed. Run `bun install`." })
  } else {
    for (const line of types.text.split("\n")) {
      const said = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line.trim())
      if (said)
        failures.push({
          place: `${forwardSlashes(said[1] as string)}:${said[2]}:${said[3]}`,
          reason: said[5] as string,
        })
    }
    if (types.code !== 0 && failures.length === 0) {
      failures.push({ place: "tsc", reason: brokeDownReason("tsc --noEmit", types) })
    }
  }

  const svelte = start([BUN, "x", "svelte-check", "--tsconfig", "./tsconfig.json", "--output", "machine"], {
    cwd: input.root,
  })
  if (svelte.missing) {
    failures.push({ place: "svelte-check", reason: "svelte-check is not installed. Run `bun install`." })
    return { failures, notes }
  }
  const before = failures.length
  for (const line of svelte.text.split("\n")) {
    const said = /^\d+ (ERROR|WARNING) "(.+?)" (\d+):(\d+) "([\s\S]*)"$/.exec(line.trim())
    if (!said) continue
    const where = `${forwardSlashes(said[2] as string)}:${said[3]}:${said[4]}`
    if (said[1] === "ERROR") failures.push({ place: where, reason: said[5] as string })
    else notes.push(`${where}: ${said[5]}`)
  }
  if (svelte.code !== 0 && failures.length === before) {
    failures.push({ place: "svelte-check", reason: brokeDownReason("svelte-check", svelte) })
  }
  return { failures, notes }
}
