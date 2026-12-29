// What the three checks of the pictures share. A check compares only the pictures of the system it
// runs on and says which it left out, because letters and edges differ between two systems.

import type { CheckInput, CheckResult } from "../check/types"
import { comparePictures, hasPlatform, madeIn, PLATFORMS, SYSTEMS } from "./compare"
import type { Platform } from "./compare"

export async function checkPictures(platform: Platform, { root }: CheckInput): Promise<CheckResult> {
  const { name, system, accepted } = PLATFORMS[platform]
  const command = `bun run pictures ${platform}`
  if (process.platform !== system) {
    const here = SYSTEMS[process.platform] ?? process.platform
    const note = `the pictures of ${name} were left out: they belong to ${SYSTEMS[system]}, and this is ${here}`
    // Windows reaches Linux through WSL; no other system reaches another one.
    const reaches = process.platform === "win32" ? `. \`${command}\` compares them.` : ""
    return { failures: [], notes: [note + reaches] }
  }
  if (!hasPlatform(root, platform)) {
    const note = `${name} has no pictures yet; the ticket that writes tools/pictures/${platform}.ts brings them`
    return { failures: [], notes: [note] }
  }

  // What the platform says while it draws is of use only when it breaks down.
  const heard: string[] = []
  try {
    const { findings } = await comparePictures(root, platform, undefined, (line) => heard.push(line))
    return {
      failures: findings.map(({ picture, what, why }) => ({
        place: `${accepted}/${picture}`,
        reason: `this picture ${what === "differs" ? what : `is ${what}`}: ${why}. Look at ${madeIn(platform)}/, or run \`${command}\`.`,
      })),
      notes: [],
    }
  } catch (error) {
    const lines = heard.map((line) => line.trim()).filter((line) => line !== "")
    const reason = [error instanceof Error ? error.message : String(error), ...lines.slice(-12)].join(" / ")
    return { failures: [{ place: `tools/pictures/${platform}.ts`, reason }], notes: [] }
  }
}
