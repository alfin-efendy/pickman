#!/usr/bin/env bun
// bun run gallery <web|flutter|egui> [page] [--mode] [--accent] [--motion] [--device]
// It hands the page and the choices to `open(page, choices)` in tools/gallery/<platform>.ts.
// Until the ticket of a platform lands that file, it answers "Not built yet." with exit code 2.

import { existsSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const PLATFORMS = ["web", "flutter", "egui"]

/** The choices a gallery takes. `accent` is one of six; the others are the platform's own. */
const CHOICES = ["mode", "accent", "motion", "device"]

/** In code the accent is called primary. These are the six the kit ships. */
const ACCENTS = ["black-and-white", "sky", "violet", "green", "amber", "red"]

export type Choices = Record<string, string>
export type Platform = { open: (page: string | undefined, choices: Choices) => number | Promise<number> }

const refuse = (line: string): never => {
  console.error(line)
  process.exit(2)
}

const argv = process.argv.slice(2)
const platform = argv[0]
if (platform === undefined || !PLATFORMS.includes(platform)) {
  refuse(
    `bun run gallery <${PLATFORMS.join("|")}> [page]: ${
      platform === undefined ? "no platform" : `${platform} is no platform of the kit`
    }.`,
  )
}

const choices: Choices = {}
let page: string | undefined
for (let index = 1; index < argv.length; index++) {
  const argument = argv[index] as string
  if (!argument.startsWith("--")) {
    if (page !== undefined) refuse(`bun run gallery: ${argument} is one page too many.`)
    page = argument
    continue
  }
  const [flag, value] = argument.includes("=")
    ? [argument.slice(2, argument.indexOf("=")), argument.slice(argument.indexOf("=") + 1)]
    : [argument.slice(2), argv[++index]]
  if (!CHOICES.includes(flag))
    refuse(
      `bun run gallery: --${flag} is no choice. The choices are ${CHOICES.map((choice) => `--${choice}`).join(", ")}.`,
    )
  if (value === undefined || value.length === 0) refuse(`bun run gallery: --${flag} wants a value.`)
  choices[flag] = value as string
}

if (choices["accent"] !== undefined && !ACCENTS.includes(choices["accent"])) {
  refuse(`bun run gallery: ${choices["accent"]} is no accent. The accents are ${ACCENTS.join(", ")}.`)
}

const file = join(import.meta.dir, `${platform}.ts`)
if (!existsSync(file)) {
  console.error(
    `Not built yet. tools/gallery/${platform}.ts does not stand yet; the ticket of that platform will.`,
  )
  process.exit(2)
}

const module = (await import(pathToFileURL(file).href)) as Platform
if (typeof module.open !== "function") {
  console.error(`tools/gallery/${platform}.ts exports no open()`)
  process.exit(1)
}
process.exit(await module.open(page, choices))
