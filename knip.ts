// What knip reads for `54-quality-unused.ts`, which findings of it are false alarms, and why. The
// findings that are true and were there before stand in .knip-suppressions.json.

import { readFileSync } from "node:fs"
import { relative } from "node:path"
import { fileURLToPath } from "node:url"

import type { KnipConfig } from "knip"
import { parse } from "svelte/compiler"

const ROOT = fileURLToPath(new URL(".", import.meta.url))

// A generated file holds what its generator writes for every component, used or not. .gitattributes
// marks them, so a new one needs no line here.
const GENERATED = readFileSync(`${ROOT}.gitattributes`, "utf8")
  .split("\n")
  .flatMap((line) => /^(\S+\.(?:ts|svelte)) .*\blinguist-generated=true/.exec(line)?.[1] ?? [])

// False alarms: what a component exports for whoever has its instance. knip follows no call through
// an instance, so the compiler below takes the word `export` away from these names, and from no other.
const REACHED: Record<string, string[]> = {
  // The runner calls both on what `mount` gave it.
  "web/gallery/src/mounted.svelte": ["set", "current"],
  "web/gallery/tests/runner/page.svelte": ["set", "current"],
  // The trials of the controls call it on what `mount` gave them.
  "web/gallery/tests/controls/in-real-time.svelte": ["set"],
  // The trial of the theme moves its parts through both.
  "web/gallery/tests/theme-trial.svelte": ["set", "move"],
  "web/gallery/tests/theme-trial-parts.svelte": ["move"],
}

type Place = { start: number; end: number }

/**
 * The scripts of a component, which knip would else read for their imports alone. Everything else is
 * blank, so that a line of a finding is the line of the file. It throws for a component that Svelte
 * cannot read, and then knip ends with the name of the file.
 */
function svelte(source: string, path: string): string {
  const reached = REACHED[relative(ROOT, path).replaceAll("\\", "/")]
  // The parser takes a byte order mark away and counts without it, so a blank stands in its place.
  const { instance, module } = parse(source.replace(/^\uFEFF/, " "), { modern: true })
  // The body of each. The types of the parser leave its place out, and say null for a script that is
  // not there, where the parser gives undefined.
  const bodies = [instance, module]
    .flatMap((script) => (script ? [script.content as unknown as Place] : []))
    .sort((one, other) => one.start - other.start)
  let read = ""
  let end = 0
  for (const body of bodies) {
    read += `${source.slice(end, body.start).replace(/[^\n]/g, " ")}${source.slice(body.start, body.end)}`
    end = body.end
  }
  if (reached === undefined) return read
  const names = new RegExp(`\\bexport (?=(?:function|const) (?:${reached.join("|")})\\b)`, "g")
  return read.replace(names, "")
}

const config: KnipConfig = {
  compilers: { svelte },
  // A folder whose files are found by their names is an entry, so a new file of it needs no line here.
  workspaces: {
    ".": {
      entry: [
        "tools/{check/checks,commands,gallery,pictures,generate/writers,generate/rules}/*.ts",
        "tools/outside/run.ts",
        // The application outside, which takes its packages from where it is copied to.
        "tools/outside/web/*.ts",
      ],
      project: ["tools/**/*.{ts,svelte}"],
    },
    "web/gallery": {
      entry: [
        // Each is started or bundled by its path.
        "src/**/{server,main,page}.ts",
        "tests/**/{page,server,kit}.ts",
        "tests/controls/*in-development.ts",
        "tests/sweeps/make-pictures.ts",
        // A false alarm: nothing imports it, and svelte-check reads it. It is there for that.
        "src/every-option.svelte",
      ],
      project: ["**/*.{ts,svelte}"],
    },
    // What the package exports is its entry, so a component is public, used in a gallery or not.
    "web/svelte": { project: ["src/**/*.{ts,svelte}"] },
  },
  ignoreDependencies: [
    // False alarms, each started or read in a way that knip does not follow.
    // `12-design-md` starts it by the path of its file below node_modules.
    "@google/design.md",
    // The release builds the Svelte package with it, by the path of its file.
    "@sveltejs/package",
    // `22-web-types` starts it with `bun x`.
    "svelte-check",
    // The oldest Svelte the kit supports, which the browser tests import under a name in a constant.
    "svelte-oldest",
  ],
  ignoreIssues: Object.fromEntries(
    GENERATED.map((path) => [path, ["files", "exports", "types", "nsExports", "nsTypes", "duplicates"]]),
  ),
}

export default config
