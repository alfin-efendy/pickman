// A test that calls a development tool. On a machine without that tool the test is skipped, under a
// name that says which tool is missing: a test that returns early would count as passed, and nobody
// would learn that it checked nothing. A tool of the gates that `bun tools/quality/install.ts` fills
// in is looked for where that command puts it.
//
// A machine that has to have every tool sets PICKMAN_EVERY_TOOL=1. There the test fails instead, so that
// no run is green which proved less. A test for another system or another browser is not asked for here:
// it skips itself, also there.

import { test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"

import { INSTALLED, toolPath } from "../quality/install"
import { onPath, ROOT } from "./sandbox"
import { readVersions } from "./versions"

/** Why that tool cannot be started here, or nothing when it can. */
function absence(tool: string): string | undefined {
  if (!INSTALLED.includes(tool)) return onPath(tool) ? undefined : "is not on the PATH"
  return toolPath(tool, readVersions(ROOT)) === undefined ? "is not installed" : undefined
}

type Declare = (name: string, body: () => void, timeout?: number) => void

/** `test`, or when something is missing here, a test that says what and does not run its body. */
function needing(what: string, why: string | undefined): Declare {
  if (why === undefined) return test
  if (process.env["PICKMAN_EVERY_TOOL"] !== "1")
    // A skip is the point: a test without its tool shows under a name that says which tool is missing.
    // eslint-disable-next-line bun:test/no-disabled-tests
    return (name, body, timeout) => test.skip(`${name} (${what} ${why})`, body, timeout)
  return (name, _body, timeout) =>
    test(
      name,
      () => {
        throw new Error(`${what} ${why}, and PICKMAN_EVERY_TOOL=1 asks for it`)
      },
      timeout,
    )
}

export function testNeeding(tool: string): Declare {
  return needing(tool, absence(tool))
}

/** The same for a test that needs a package below node_modules. */
export function testNeedingPackage(name: string): Declare {
  const installed = existsSync(join(ROOT, "node_modules", ...name.split("/")))
  return needing(name, installed ? undefined : "is not installed")
}
