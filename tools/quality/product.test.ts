// What counts as product code, tried in a repository of a few files.

import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { productCode } from "./product"

const root = mkdtempSync(join(tmpdir(), "pickman-product-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const PRODUCT = [
  "flutter/gallery/lib/page.dart",
  "rust/crates/egui/src/button.rs",
  // The tests of Rust that stand inside a module are part of its file.
  "rust/crates/egui/src/testing.rs",
  // Only the folders docs/ and design/ of the root are left out.
  "tools/generate/docs/parts.ts",
  "tools/generate/writers/design.ts",
  "web/gallery/src/latest.ts",
  "web/svelte/src/button/button.svelte",
]
const LEFT_OUT = [
  "design/gallery/example.ts",
  "docs/specs/example.ts",
  "flutter/gallery/integration_test/cases.dart",
  "flutter/pickman/test/button/stage.dart",
  "flutter/pickman/lib/button_test.dart",
  "rust/crates/egui/tests/it/button.rs",
  "tools/check/run.test.ts",
  "tools/generate/look/egui/test/button.rs",
  "web/gallery/tests/runner/runner.ts",
  "web/gallery/src/button.spec.ts",
  "web/svelte/src/theme/clock-of-a-test.ts",
  // Marked in .gitattributes, in both ways of writing the mark.
  "flutter/pickman/lib/tokens.g.dart",
  "web/svelte/src/button/look.ts",
]

const write = (path: string, content: string) => {
  const file = join(root, ...path.split("/"))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}
const git = (...args: string[]) => expect(Bun.spawnSync(["git", ...args], { cwd: root }).exitCode).toBe(0)

for (const path of [...PRODUCT, ...LEFT_OUT, "web/svelte/src/button/notes.md", "tools/gone.ts"])
  write(path, "x\n")
write(".gitattributes", "*.g.dart linguist-generated=true\nweb/svelte/src/*/look.ts linguist-generated\n")
git("init", "-q")
git("add", "-A")
write("tools/loose.ts", "x\n")
rmSync(join(root, "tools", "gone.ts"))

describe("productCode", () => {
  test("gives the tracked source files that are no test, not generated and not below docs/ or design/", () => {
    expect(productCode(root, [".ts", ".svelte", ".dart", ".rs"]).sort()).toEqual([...PRODUCT].sort())
  })

  test("gives the files of the endings it is asked for", () => {
    expect(productCode(root, [".dart"])).toEqual(["flutter/gallery/lib/page.dart"])
  })
})
