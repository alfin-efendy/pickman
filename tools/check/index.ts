#!/usr/bin/env bun
// bun run check [design|web|flutter|rust|quality] [--join <folder>], or bun run check --only <check>
// [--shard <i>/<n>]: the one entrance for every check of the repository. It ends with 0 when nothing failed,
// with 1 and a list of failures when something did, and with 2 when it was asked for something that it does
// not have.

import { check } from "./run"

const parts = process.argv.slice(2)

/** What stands behind an option, taken out of the parts. Without it, the empty one, which check() refuses. */
function valueOf(option: string): string | undefined {
  const at = parts.indexOf(option)
  return at < 0 ? undefined : (parts.splice(at, 2)[1] ?? "")
}
const only = valueOf("--only")
const shard = valueOf("--shard")
const join = valueOf("--join")

try {
  const run = await check({ parts, only, shard, join })
  process.exit(run.code)
} catch (error) {
  console.error(`bun run check ran nothing: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
