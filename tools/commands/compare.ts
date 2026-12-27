// bun run compare [page]
// It makes fresh pictures of the three galleries on this machine, lays them side by side on one HTML
// page, and prints the path of that page last. It accepts none of them. It ends with 0 when each example
// has its picture or a good reason to have none, with 1 when a platform broke down or a picture is
// missing, and with 2 when it was asked for something it does not know.

import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { makeAll } from "../compare/make"
import { comparePage } from "../compare/page"
import { readDesign } from "../contracts/read"
import { isPage } from "../pictures/compare"
import { inTurn } from "../pictures/turn"

const ROOT = join(import.meta.dir, "..", "..")

/** Everything that a run makes, emptied by the next one. git leaves it out. */
const FOLDER = join(ROOT, "build", "compare")

export async function start(args: string[]): Promise<number> {
  const [asked, ...more] = args
  if (more.length > 0 || (asked !== undefined && !isPage(asked))) {
    const refused =
      more.length > 0
        ? `${more.join(" ")} is too much`
        : `${asked} is no name of a page: it has lower case letters, digits and hyphens`
    console.error(`bun run compare [page]: ${refused}.`)
    return 2
  }

  const command = `bun run compare${asked === undefined ? "" : ` ${asked}`}`
  const design = readDesign()
  if (design.refusals.length > 0) {
    // The design says which examples there are, so without it the page could not say what is missing.
    for (const { place, reason } of design.refusals) console.error(`  ${place}: ${reason}`)
    console.error(`${command}: the design is refused, so nothing was compared.`)
    return 1
  }

  const waits = () => console.log("waits for another run of `bun run compare` in this checkout")
  return await inTurn(`${FOLDER}.turn`, waits, async () => {
    rmSync(FOLDER, { recursive: true, force: true })
    mkdirSync(FOLDER, { recursive: true })
    const wanted = asked === undefined ? [] : [asked]
    const failures = await makeAll(ROOT, wanted, FOLDER, (line) => console.log(line))
    const made = { folder: FOLDER, design, failures }
    const { html, pages, faults } = comparePage(asked === undefined ? made : { ...made, asked })
    if (pages.length === 0 && faults.length === 0) {
      console.error(`${command}: no gallery has a page ${asked}.`)
      return 2
    }

    const file = join(FOLDER, "index.html")
    writeFileSync(file, html)
    for (const fault of faults) console.log(`  ${fault}`)
    const many = `${faults.length} fault${faults.length === 1 ? "" : "s"}`
    const missing = faults.length === 0 ? "" : ` Not every picture is there: ${many}.`
    console.log(`${command}: ${pages.join(", ")}.${missing}`)
    console.log(file)
    return faults.length === 0 ? 0 : 1
  })
}
