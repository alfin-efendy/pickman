// Fresh pictures of the three galleries for `bun run compare`, all on the machine it runs on. They are
// only looked at: `bun run pictures` is what compares each platform with its accepted ones.

import { mkdirSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { PLATFORMS as NAMES } from "../contracts/types"
import { makeHere, PLATFORMS } from "../pictures/compare"
import { SCALE } from "./page"
import type { Failure, Made } from "./rows"

/** How many of its last lines are kept of a platform that broke down. */
const LINES = 60

/**
 * Makes the pictures of these pages, or of every page when there are none, one platform after the other
 * and each below `folder` under its name. One that breaks down keeps none of the others from its turn.
 */
export async function makeAll(
  root: string,
  pages: string[],
  folder: string,
  log: (line: string) => void,
): Promise<Made["failures"]> {
  const failures: Made["failures"] = {}
  for (const platform of NAMES) {
    log(`The pictures of ${PLATFORMS[platform].name}:`)
    const said: string[] = []
    const made = join(folder, platform)
    mkdirSync(made, { recursive: true })
    const code = await makeHere(root, platform, pages, made, SCALE, (line) => {
      said.push(Bun.stripANSI(line))
      log(`  ${line}`)
    })
    const reason =
      code !== 0
        ? (reasonIn(said) ?? `tools/pictures/${platform}.ts ended with ${code}`)
        : pages.length === 0 && readdirSync(made).length === 0
          ? "it made no picture at all"
          : undefined
    if (reason !== undefined) failures[platform] = { reason, said: said.slice(-LINES) } satisfies Failure
  }
  return failures
}

/** What a platform threw. Bun writes it behind "error: ", below the lines of the code around it. */
const reasonIn = (said: string[]): string | undefined =>
  said.findLast((line) => line.startsWith("error: "))?.slice("error: ".length)
