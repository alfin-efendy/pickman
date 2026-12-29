import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import { SLOW } from "../check/slow"
import { tracked } from "../check/tracked"
import { plan } from "../generate/run"

const ROOT = join(import.meta.dir, "..", "..")

/** Which of these files .gitattributes marks as generated, so that GitHub folds them in a pull request. */
function marked(paths: string[]): string[] {
  const ran = Bun.spawnSync(["git", "check-attr", "-z", "--stdin", "linguist-generated"], {
    cwd: ROOT,
    stdin: Buffer.from(paths.map((path) => `${path}\0`).join("")),
  })
  // For each file its path, the name of the attribute and its value.
  const said = ran.stdout.toString().split("\0")
  return paths.filter((_, at) => said[at * 3 + 2] === "true")
}

describe(".gitattributes", () => {
  test(
    "marks every generated file, and no file that a person writes",
    async () => {
      const { files } = await plan()
      // The text of DESIGN.md is written by hand.
      const generated = files.map(({ path }) => path).filter((path) => path !== "DESIGN.md")
      expect(generated.length).toBeGreaterThan(20)
      const known = marked(generated)
      expect(generated.filter((path) => !known.includes(path))).toEqual([])
      const byHand = tracked(ROOT).filter((path) => !generated.includes(path))
      expect(marked(byHand)).toEqual([])
    },
    SLOW,
  )

  test("marks those of a component to come too", () => {
    const toCome = [
      "docs/components/toggle-group.md",
      "flutter/gallery/assets/contracts/toggle-group.json",
      "flutter/pickman/docs/toggle-group.md",
      "flutter/pickman/lib/src/toggle_group/look.g.dart",
      "rust/crates/egui/docs/toggle-group.md",
      "rust/crates/egui/src/components/toggle_group/look.rs",
      "web/svelte/docs/toggle-group.md",
      "web/svelte/src/toggle-group/look.css",
      "web/svelte/src/toggle-group/look.ts",
    ]
    expect(marked(toCome)).toEqual(toCome)
  })
})
