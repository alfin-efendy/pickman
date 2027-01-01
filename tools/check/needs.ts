// A test that calls a development tool. On a machine without that tool the test is skipped, under a
// name that says which tool is missing: a test that returns early would count as passed, and nobody
// would learn that it checked nothing. A tool of the gates that `bun tools/quality/install.ts` fills
// in is looked for where that command puts it.

import { test } from "bun:test"

import { toolPath } from "../quality/install"
import { onPath, ROOT } from "./sandbox"
import { readVersions } from "./versions"

/** Why that tool cannot be started here, or nothing when it can. */
function absence(tool: string): string | undefined {
  if (onPath(tool)) return undefined
  const versions = readVersions(ROOT)
  if (versions.tools[tool] === undefined) return "is not on the PATH"
  return toolPath(tool, versions) === undefined ? "is not installed" : undefined
}

export function testNeeding(tool: string): (name: string, body: () => void, timeout?: number) => void {
  const why = absence(tool)
  if (why === undefined) return test
  return (name, body, timeout) => test.skip(`${name} (${tool} ${why})`, body, timeout)
}
