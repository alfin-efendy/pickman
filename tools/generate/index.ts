#!/usr/bin/env bun
// bun run generate: the token files become CSS variables, Dart constants and Rust constants.
// It prints the path of each file that changed, and nothing else when nothing changed.

import { generate } from "./run"

try {
  const result = await generate()
  process.exit(result.code)
} catch (error) {
  console.error(`bun run generate wrote nothing: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
