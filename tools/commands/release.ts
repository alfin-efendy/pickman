// bun run release <version>
// It writes the version into every package, commits it on main and makes two tags, all on this
// machine, and ends with the line that pushes them. It ends with 0 when they stand, with 1 when it
// refused or a step failed, and with 2 when it was asked for something that is no version.

import { join } from "node:path"

import { release } from "../release/release"
import { isVersion } from "../release/version"

const ROOT = join(import.meta.dir, "..", "..")

export function start(args: string[]): number {
  const [version = "", ...more] = args
  if (more.length > 0 || !isVersion(version)) {
    const refused = more.length > 0 ? `${more.join(" ")} is too much` : `"${version}" is no version`
    console.error(`bun run release <version>: ${refused}. A version looks like 0.1.0 or 0.1.0-try.`)
    return 2
  }
  try {
    release(ROOT, version, (line) => console.log(line))
    return 0
  } catch (error) {
    console.error(`bun run release ${version}: ${error instanceof Error ? error.message : String(error)}.`)
    return 1
  }
}
