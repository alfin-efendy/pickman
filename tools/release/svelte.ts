// The Svelte package as an application gets it by its tag. Bun takes a package only from the root of a
// repository, so the tag holds this folder alone: `dist/` with scripts, components, stylesheets and
// types, `docs/` with the page of each component, the manifest that points at them, and the licences.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, resolve } from "node:path"

import { BUN, brokeDownReason, start } from "../check/tool"
import { tracked } from "../check/tracked"

const PACKAGE = "web/svelte"

/** A test, and what only tests use, such as `clock-of-a-test.ts`. */
const OF_A_TEST = /(\.test|-of-a-test)\.ts$/

type Exports = { [path: string]: string | null | Exports }

/** Where the packager puts what a path of the sources stands for, as a script or as its types. */
function builtPath(path: string, types: boolean): string {
  if (!path.startsWith("./src/")) return path
  const built = path.replace(/^\.\/src/, types ? "./dist/types" : "./dist/src")
  return built.replace(/\.ts$/, types ? ".d.ts" : ".js")
}

function builtExports(exports: Exports): Exports {
  const built = Object.entries(exports).map(([name, to]): [string, Exports[string]] => {
    if (to === null) return [name, to]
    return [name, typeof to === "string" ? builtPath(to, name === "types") : builtExports(to)]
  })
  // The first condition that fits wins, and beside a script of `dist/src` stand no types.
  return Object.fromEntries(built.sort(([a], [b]) => Number(b === "types") - Number(a === "types")))
}

/** The manifest of the sources as that of the built package. */
function builtManifest(source: string, version: string): string {
  const { scripts, ...manifest } = JSON.parse(source) as Record<string, unknown>
  void scripts // They work on the sources, which the tag does not hold.
  const built = {
    ...manifest,
    version,
    files: ["dist", "docs", "THIRD_PARTY_NOTICES.md"],
    exports: builtExports(manifest["exports"] as Exports),
  }
  return `${JSON.stringify(built, null, 2)}\n`
}

/**
 * The sources leave the ending out, `from "./spring"`, which a bundler finds. Node does not, and
 * neither does TypeScript for it, so in the built package each import names its file.
 */
function nameEndings(file: string): void {
  const stands = (path: string) => existsSync(resolve(dirname(file), path))
  const text = readFileSync(file, "utf8")
  const named = text.replace(
    /(\b(?:from|import) ?\(?")(\.{1,2}\/[^"]+)(?=")/g,
    (whole: string, front: string, path: string) => {
      if (stands(`${path}.ts`)) return `${front}${path}.js`
      return stands(`${path}/index.ts`) ? `${front}${path}/index.js` : whole
    },
  )
  writeFileSync(file, named)
}

/** Builds the package of the checkout `root` into `folder`, which it makes. */
export function buildSvelte(root: string, folder: string, version: string): void {
  const files = tracked(root).filter((path) => path.startsWith(`${PACKAGE}/`) && !OF_A_TEST.test(path))
  for (const path of files) {
    const to = join(folder, path.slice(PACKAGE.length + 1))
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(join(root, path), to)
  }
  copyFileSync(join(root, "THIRD_PARTY_NOTICES.md"), join(folder, "THIRD_PARTY_NOTICES.md"))
  const manifest = join(folder, "package.json")
  writeFileSync(manifest, builtManifest(readFileSync(manifest, "utf8"), version))

  const sources = join(folder, "src")
  for (const path of readdirSync(sources, { recursive: true, encoding: "utf8" })) {
    if (/\.(ts|svelte)$/.test(path)) nameEndings(join(sources, path))
  }
  const packager = join(root, "node_modules", "@sveltejs", "package", "svelte-package.js")
  const ran = start([BUN, packager, "--input", "src", "--output", "dist"], { cwd: folder })
  // It ends with 0 as well when a path of the exports leads nowhere, and only says so.
  if (ran.code !== 0 || ran.text.includes("found the following issues")) {
    throw new Error(`the Svelte package cannot be built: ${brokeDownReason("svelte-package", ran)}`)
  }
  rmSync(sources, { recursive: true })
}
