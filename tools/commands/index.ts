#!/usr/bin/env bun
// The entrance of `bun run pictures`, `bun run compare` and `bun run release`.
// Each is one file in tools/commands/, named after the command, exporting
// `start(args: string[]): number | Promise<number>`, which gives the exit code.
// Until its ticket lands that file, the command answers "Not built yet." with exit code 2.

import { existsSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

/** The commands of the plan. A name outside this list is answered the same way. */
const COMMANDS = ["pictures", "compare", "release"]

export type Command = { start: (args: string[]) => number | Promise<number> }

const [name, ...args] = process.argv.slice(2)

if (name === undefined || name.length === 0) {
  console.error(`bun run <command>: ${COMMANDS.join(", ")}.`)
  process.exit(2)
}

const file = join(import.meta.dir, `${name}.ts`)
if (!existsSync(file)) {
  console.error(
    `Not built yet. ${`tools/commands/${name}.ts`} does not stand yet; the ticket that fills it will.`,
  )
  process.exit(2)
}

const command = (await import(pathToFileURL(file).href)) as Command
if (typeof command.start !== "function") {
  console.error(`tools/commands/${name}.ts exports no start()`)
  process.exit(1)
}
process.exit(await command.start(args))
