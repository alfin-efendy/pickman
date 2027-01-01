// Clippy measures the complexity of no function marked `#[test]`, and has no setting for it. So it reads
// the workspace a second time, from a copy in which each `#[test]` is `#[cfg(test)]`: the function
// still compiles for the tests, in the same line, and is measured as any other.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { start } from "./tool"

/** Below rust/target, so that git leaves the copy out and it is kept with what cargo has built. */
const PLACE = "rust/target/test-bodies"

/** What cargo reads: the workspace, and the values that its code takes in with `include_str!`. */
const READ = ["rust", "design"]

/** Every file of these folders that git tracks or would track. */
function filesOf(root: string): string[] {
  const ran = start(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", ...READ], {
    cwd: root,
  })
  if (ran.code !== 0) throw new Error(`git ls-files ended with ${ran.code}: ${ran.text.trim()}`)
  return ran.out
    .split("\0")
    .filter((path) => path !== "" && !path.startsWith("rust/target/") && existsSync(join(root, path)))
}

const unmarked = (path: string, bytes: Buffer) =>
  path.endsWith(".rs")
    ? Buffer.from(bytes.toString("utf8").replace(/^([ \t]*)#\[test\]/gm, "$1#[cfg(test)]"))
    : bytes

/**
 * Brings the copy up to date and says where its workspace stands and where cargo builds it. Only a file
 * that changed is written, so that cargo reads again only what did.
 */
export function withoutTestMarks(root: string): { workspace: string; target: string } {
  const tree = join(root, PLACE, "tree")
  const files = new Set(filesOf(root))
  const standing = existsSync(tree) ? (readdirSync(tree, { recursive: true }) as string[]) : []
  // A folder stays; a file that is gone from the checkout goes from the copy.
  for (const path of standing.map((one) => one.replaceAll("\\", "/"))) {
    if (!files.has(path) && !existsSync(join(root, path))) {
      rmSync(join(tree, path), { recursive: true, force: true })
    }
  }
  for (const path of files) {
    const text = unmarked(path, readFileSync(join(root, path)))
    const copy = join(tree, path)
    if (existsSync(copy) && readFileSync(copy).equals(text)) continue
    mkdirSync(dirname(copy), { recursive: true })
    writeFileSync(copy, text)
  }
  return { workspace: join(tree, "rust"), target: join(root, PLACE, "target") }
}
