// bun run pictures <web|flutter|egui> [page] [--accept]
// It makes the pictures of a platform on the system they belong to, compares them with the accepted
// ones, and names each that is new, differs or is left over. It ends with 0 when every picture is as
// accepted or was accepted now, with 1 when one is not or none could be made, and with 2 when it was
// asked for something it does not know.

import { join } from "node:path"

import { comparePictures, hasPlatform, isPage, isPlatform, madeIn, PLATFORMS } from "../pictures/compare"

const ROOT = join(import.meta.dir, "..", "..")

const USAGE = `bun run pictures <${Object.keys(PLATFORMS).join("|")}> [page] [--accept]`

export async function start(args: string[]): Promise<number> {
  const accept = args.includes("--accept")
  const [platform = "", page, ...more] = args.filter((argument) => argument !== "--accept")
  const refused = !isPlatform(platform)
    ? `${platform === "" ? "no platform" : `${platform} is no platform of the kit`}.`
    : page !== undefined && !isPage(page)
      ? `${page} is no name of a page: it has lower case letters, digits and hyphens.`
      : more.length > 0
        ? `${more.join(" ")} is too much.`
        : undefined
  if (!isPlatform(platform) || refused !== undefined) {
    console.error(`${USAGE}: ${refused}`)
    return 2
  }
  if (!hasPlatform(ROOT, platform)) {
    console.error(
      `Not built yet. tools/pictures/${platform}.ts does not stand yet; its ticket will write it.`,
    )
    return 2
  }

  const command = `bun run pictures ${platform}${page === undefined ? "" : ` ${page}`}`
  try {
    const { made, findings, accepted } = await comparePictures(
      ROOT,
      platform,
      page,
      (line) => console.log(line),
      accept,
    )
    const many = `${made} picture${made === 1 ? "" : "s"}`
    if (findings.length === 0) {
      console.log(`${command}: ${many}, each as accepted.`)
      return 0
    }
    for (const { picture, what, why } of findings) console.log(`  ${what.padEnd(10)}  ${picture}: ${why}`)
    if (accepted) {
      console.log(`${command}: ${many}. Accepted into ${PLATFORMS[platform].accepted}/: ${findings.length}.`)
      return 0
    }
    const unreadable = findings.filter(({ what }) => what === "unreadable").length
    if (unreadable > 0) {
      console.log(
        `${command}: ${many}. Not as accepted: ${findings.length}, and ${unreadable} of them cannot be read, so nothing ${accept ? "was" : "can be"} accepted. Look at ${madeIn(platform)}/. A broken accepted picture that is deleted comes back as a new one.`,
      )
      return 1
    }
    console.log(
      `${command}: ${many}. Not as accepted: ${findings.length}. Look at ${madeIn(platform)}/, and accept them with \`${command} --accept\`.`,
    )
    return 1
  } catch (error) {
    console.error(`${command}: ${error instanceof Error ? error.message : String(error)}.`)
    return 1
  }
}
