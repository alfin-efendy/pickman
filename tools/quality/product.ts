// The product code, which the gates of the part `quality` read: every tracked source file except
// generated files, tests, docs/ and design/. Galleries and tools/ are product code.

import { existsSync } from "node:fs"
import { join } from "node:path"

import { brokeDownReason, start } from "../check/tool"
import { tracked } from "../check/tracked"

/** A test is a file of its own: in a folder for tests, or with a name that says it. */
const TEST = /(^|\/)(test|tests|integration_test)\/|\.(test|spec)\.ts$|_test\.dart$|-of-a-test\.ts$/
const LEFT_OUT = /^(docs|design)\//

/** The files among these that .gitattributes marks as generated. */
function markedGenerated(root: string, files: string[]): Set<string> {
  const ran = start(["git", "check-attr", "-z", "--stdin", "linguist-generated"], {
    cwd: root,
    input: files.join("\0"),
  })
  if (ran.code !== 0) throw new Error(brokeDownReason("git check-attr", ran))
  // For each file: its path, the name of the attribute and its value.
  const said = ran.out.split("\0")
  const marked = new Set<string>()
  for (let at = 0; at + 2 < said.length; at += 3) {
    if (said[at + 2] === "set" || said[at + 2] === "true") marked.add(said[at]!)
  }
  return marked
}

/** The tracked files of the product code with one of these endings, by their paths from the root. */
export function productCode(root: string, endings: string[]): string[] {
  const files = tracked(root).filter(
    (path) =>
      endings.some((ending) => path.endsWith(ending)) &&
      !LEFT_OUT.test(path) &&
      !TEST.test(path) &&
      // A file that somebody took away without telling git is not there to be read.
      existsSync(join(root, path)),
  )
  const generated = markedGenerated(root, files)
  return files.filter((path) => !generated.has(path))
}
