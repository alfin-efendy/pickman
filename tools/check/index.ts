#!/usr/bin/env bun
// bun run check [design|web|flutter|rust|quality], or bun run check --only <check>: the one entrance for
// every check of the repository. It ends with 0 when nothing failed, with 1 and a list of failures when
// something did, and with 2 when it was asked for something that it does not have.

import { check } from "./run"

const parts = process.argv.slice(2)
const at = parts.indexOf("--only")
// Without a name behind it, --only gets the empty one, which check() refuses.
const only = at < 0 ? undefined : (parts.splice(at, 2)[1] ?? "")

try {
  const run = await check({ parts, only })
  process.exit(run.code)
} catch (error) {
  console.error(`bun run check ran nothing: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
