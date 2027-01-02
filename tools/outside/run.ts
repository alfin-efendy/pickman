#!/usr/bin/env bun
// bun tools/outside/run.ts <path|tag> [--from github]
// Copies the three applications of this folder to a folder outside the repository, points them at the
// packages of this checkout or at a tag, builds and tests them, and lists what each pulls in. A tag comes
// from this repository, or from GitHub. `svelte-v0.1.0` builds the Svelte application alone.
// It ends with 0 when all of it holds, with 1 when something does not, and with 2 when it was asked for
// something else.

import { mkdirSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { inTurn } from "../pictures/turn"
import { flutter } from "./flutter"
import type { Built, Job } from "./job"
import { compare } from "./lists"
import { rust } from "./rust"
import { find, read } from "./source"
import type { Asked } from "./source"
import { web } from "./web"

const ROOT = join(import.meta.dir, "..", "..")
const APPLICATIONS: Record<string, (job: Job) => Built> = { web, flutter, rust }

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Everything, one application after the other, in the folder `outside`. Gives what does not hold. */
function run(asked: Asked, outside: string): string[] {
  const source = find(ROOT, asked)
  try {
    rmSync(outside, { recursive: true, force: true })
  } catch (error) {
    throw new Error(`${outside} cannot be emptied. Is one of its applications open? ${reasonOf(error)}`, {
      cause: error,
    })
  }
  mkdirSync(outside, { recursive: true })
  console.log(`The packages of version ${source.version}, from ${asked.version ? source.svelte : ROOT}`)
  console.log(`The applications, in ${outside}`)

  const faults: string[] = []
  const open: string[] = []
  for (const [name, build] of Object.entries(APPLICATIONS)) {
    if (asked.onlySvelte && name !== "web") continue
    const say = (line: string) => console.log(`${name}: ${line}`)
    const folder = join(outside, name)
    console.log("")
    try {
      const built = build({ source, sources: join(import.meta.dir, name), folder, say })
      say("it opens, and a press on the Button turns the Switch on")
      for (const comparison of built.comparisons) {
        const { added, wrong } = compare(comparison)
        say(`to ${comparison.what}, the kit adds ${added.length} to ${comparison.without.length}:`)
        for (const entry of added) console.log(`  ${entry}`)
        faults.push(...wrong.map((what) => `${name}: ${what} (${comparison.what})`))
      }
      open.push(`  ${built.open}   in ${folder}`)
    } catch (error) {
      say("it failed, for the reason at the end")
      faults.push(`${name}: ${reasonOf(error)}`)
    }
  }
  if (open.length > 0) console.log(["", "To open them yourself:", ...open].join("\n"))
  console.log(`\nThe next run of this checkout empties ${outside}. Remove it when you need it no more.`)
  return faults
}

async function main(): Promise<number> {
  const asked = read(process.argv.slice(2))
  if (asked === undefined) {
    const usage = "bun tools/outside/run.ts <path|tag> [--from github]"
    console.error(`${usage}: \`path\` for the packages of this checkout, or a tag such as v0.1.0`)
    return 2
  }
  // One folder for each checkout, because two of them never share what Cargo builds. It has spaces in its
  // name, as folders of people have.
  const checkout = Bun.hash(realpathSync(ROOT)).toString(36).slice(0, 6)
  const outside = join(realpathSync(tmpdir()), `pickman outside ${checkout}`)
  const waits = () => console.log("Another run of this checkout is not done yet, and this one waits for it.")
  try {
    const faults = await inTurn(join(ROOT, "build", "outside.turn"), waits, async () => run(asked, outside))
    if (faults.length === 0) {
      console.log("\nAll of it holds.")
      return 0
    }
    console.error(["", "What does not hold:", ...faults].join("\n"))
  } catch (error) {
    console.error(reasonOf(error))
  }
  return 1
}

process.exit(await main())
