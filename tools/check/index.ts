#!/usr/bin/env bun
// bun run check [design|web|flutter|rust]: the one entrance for every check of the repository.
// It ends with 0 when nothing failed, with 1 and a list of failures when something did, and with
// 2 when it was asked for something that is no part.

import { check } from "./run"

try {
  const run = await check({ parts: process.argv.slice(2) })
  process.exit(run.code)
} catch (error) {
  console.error(`bun run check ran nothing: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
