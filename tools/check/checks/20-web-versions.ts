// Playwright, its browsers and the two Svelte versions are the ones versions.json names.
// The pictures of a component depend on the browser down to its revision, so another one is a
// failure. A browser that is not installed yet is a note: ticket 09 installs Firefox and WebKit.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { BUN, brokeDownReason, found, missingReason, notInstalled, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

/** The browsers the kit draws with. The others of Playwright are tools of its own. */
const BROWSERS = ["chromium", "chromium-headless-shell", "firefox", "webkit"]

/** The browser the web tests need today. Firefox and WebKit come with ticket 09. */
const NEEDED = ["chromium", "chromium-headless-shell"]

const installed = (name: string, root: string) => ({ name, root })

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  void installed

  const missing = notInstalled(input.root, ["@playwright/test"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const version = start([BUN, "x", "playwright", "--version"], { cwd: input.root })
  if (version.missing) {
    failures.push({ place: "playwright", reason: missingReason("Playwright", input.versions.playwright) })
  } else if (version.code !== 0) {
    failures.push({ place: "playwright", reason: brokeDownReason("playwright --version", version) })
  } else {
    const said = found(version, /Version ([0-9][^\s]*)/)
    if (said !== input.versions.playwright) {
      failures.push({
        place: "playwright",
        reason: `Playwright ${said ?? "of no version"} is installed, and versions.json asks for ${input.versions.playwright}`,
      })
    }
  }

  // The dry run says which revision of which browser this Playwright wants, and where it looks for it.
  const browsers = start([BUN, "x", "playwright", "install", "--dry-run"], { cwd: input.root })
  if (browsers.code !== 0) {
    failures.push({ place: "playwright", reason: brokeDownReason("playwright install --dry-run", browsers) })
  } else {
    for (const name of BROWSERS) {
      const wanted = input.versions.browsers[name]
      if (wanted === undefined) {
        failures.push({ place: "versions.json", reason: `versions.json names no revision of ${name}` })
        continue
      }
      const revision = found(browsers, new RegExp(`\\(playwright ${name} v([0-9]+)\\)`))
      if (revision === undefined) {
        failures.push({ place: "playwright", reason: `Playwright says nothing of the browser ${name}` })
        continue
      }
      if (revision !== wanted) {
        failures.push({
          place: "playwright",
          reason: `Playwright wants ${name} ${revision}, and versions.json asks for ${wanted}`,
        })
        continue
      }
      const where = found(
        browsers,
        new RegExp(`\\(playwright ${name} v${revision}\\)[\\s\\S]*?Install location:\\s+(\\S[^\\n]*)`),
      )
      const stands = where !== undefined && existsSync(where.trim())
      if (stands) continue
      if (NEEDED.includes(name)) {
        failures.push({
          place: "playwright",
          reason: `${name} ${wanted} is not installed. Run \`bun x playwright install ${name}\`.`,
        })
      } else {
        notes.push(`${name} ${wanted} is not installed here; the pictures of ticket 09 install it`)
      }
    }
  }

  for (const [which, folder] of [
    ["newest", "svelte"],
    ["oldest", "svelte-oldest"],
  ] as const) {
    const wanted = input.versions.svelte[which]
    const manifest = join(input.root, "node_modules", folder, "package.json")
    if (!existsSync(manifest)) {
      failures.push({
        place: `node_modules/${folder}`,
        reason: `the ${which} svelte, ${wanted}, is not installed. Run \`bun install\`.`,
      })
      continue
    }
    const said = (JSON.parse(readFileSync(manifest, "utf8")) as { version?: string }).version
    if (said !== wanted) {
      failures.push({
        place: `node_modules/${folder}`,
        reason: `svelte ${said ?? "of no version"} is installed as the ${which}, and versions.json asks for ${wanted}`,
      })
    }
  }

  return { failures, notes }
}
