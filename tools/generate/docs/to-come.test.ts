// The pages of components whose contracts nobody has written yet, from the trial contracts in test/.
// The three first contracts have no content, no role that depends on an option and no entries, so a
// page that is right for them says little about these.

import { afterAll, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { ROOT } from "../../check/sandbox"
import { readContracts } from "../../contracts/read"
import type { Loose } from "../../contracts/test/trial"
import { everyOption } from "../look/svelte/every-option"
import { readTokens } from "../tokens"
import { write } from "../writers/docs"
import { below, headings, rowOf, SECTIONS, widths } from "./test/read-page"
import { TO_COME } from "./test/to-come"

const places: string[] = []
afterAll(() => places.forEach((place) => rmSync(place, { recursive: true, force: true })))

/** What the writer makes of contracts to come, with these files beside them. */
function written(contracts: Record<string, Loose>, files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "pickman-to-come-"))
  places.push(root)
  for (const part of ["tokens", "component.schema.json"])
    cpSync(join(ROOT, "design", part), join(root, "design", part), { recursive: true })
  const contents = Object.entries(contracts).map(([file, contract]) => [
    `design/components/${file}.json`,
    JSON.stringify(contract),
  ])
  for (const [path, content] of [...contents, ...Object.entries(files)] as [string, string][]) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  const pages = write({ root, tokens: readTokens(join(root, "design")) })
  return {
    pageOf: (file: string) =>
      pages.find(({ path }) => path === `docs/components/${file}.md`)?.content ?? `there is no page ${file}`,
    contracts: readContracts(join(root, "design")),
  }
}

const { pageOf, contracts } = written(TO_COME)
const statesOf = (file: string) => below(pageOf(file), 2, "States and keys")

describe("the page of a component to come", () => {
  test("has every section and sound tables", () => {
    expect(contracts).toHaveLength(10)
    for (const file of Object.keys(TO_COME)) {
      const text = pageOf(file)
      expect({ file, sections: headings(text, 2) }).toEqual({ file, sections: SECTIONS })
      expect({ file, broken: widths(text).filter((each) => each.length !== 1) }).toEqual({ file, broken: [] })
      expect({ file, garbled: /undefined|\[object|NaN/.exec(text)?.[0] }).toEqual({
        file,
        garbled: undefined,
      })
    }
  })

  test("says where it has no role, and never takes none for the name of one", () => {
    const role = (file: string) => statesOf(file).split("\n")[0]
    expect(role("separator")).toBe(
      "- A screen reader announces it as `separator` (`decorative` is `false`). It has no name of its own. " +
        "It has no role while `decorative` is `true`.",
    )
    expect(role("badge")).toBe(
      "- A screen reader announces it as `status` (`live` is `true`), by its `label`. " +
        "It has no role while `live` is `false`.",
    )
    expect(role("typography")).toBe(
      "- A screen reader announces it as `heading` (with `level`), by its `text`. It has no role without `level`.",
    )
    // A part of several kinds says it beside the kind.
    expect(rowOf(statesOf("dropdown-menu"), "`row`")?.[1]).toContain(
      "<br>no role (`groupLabel`)<br>`separator` (`separator`)",
    )
    for (const file of Object.keys(TO_COME))
      expect({ file, none: statesOf(file).includes("`none`") }).toEqual({ file, none: false })
  })

  test("denies its states only where neither it nor a part of it has one", () => {
    const denied = (file: string) =>
      statesOf(file)
        .split("\n")
        .find((line) => /no state/.test(line))
    // The trigger of these two is expanded while the panel is open.
    for (const file of ["popover", "dropdown-menu"])
      expect({ file, denied: denied(file) }).toEqual({
        file,
        denied: "- It has no states of its own. Those of its parts stand in the table below.",
      })
    // The part of a Card with a role is its title, which has no state either.
    for (const file of ["card", "separator"])
      expect({ file, denied: denied(file) }).toEqual({ file, denied: "- It has no states." })
    expect(denied("select")).toBeUndefined()
  })

  test("speaks of one state as one", () => {
    expect(statesOf("badge")).toContain("- A screen reader announces the state busy.\n")
    expect(statesOf("tabs")).toContain("- Its look changes in the state hover.\n")
    expect(statesOf("select")).toContain(
      "- A screen reader announces the states expanded, disabled, busy and invalid.\n",
    )
  })

  test("says how to import it, by every name that Svelte has for it, and that it needs the theme", () => {
    const own = "<!-- example -->\n<One />\n<!-- end of example -->\n"
    const other = "// example\none();\n// end of example\n"
    const on = (file: string) => ({ ...TO_COME[file], platforms: { web: true, flutter: true, egui: true } })
    const examples = (file: string) => ({
      [`web/gallery/src/components/${file}/example.svelte`]: own,
      [`flutter/gallery/lib/components/${file}/example.dart`]: other,
      [`rust/gallery/src/components/${file}/example.rs`]: other,
    })
    const built = written(
      { dialog: on("dialog"), toast: on("toast") },
      { ...examples("dialog"), ...examples("toast") },
    )
    const said = (file: string, language: string) =>
      below(below(built.pageOf(file), 2, "Example"), 3, language).split("\n")[0]
    expect(said("dialog", "Svelte")).toBe(
      'Write `import { Dialog, DialogTitle, DialogDescription, DialogContent, DialogActions, DialogTrigger } from "@pickman/svelte/dialog"` ' +
        "and use it inside the `<Theme>` of `@pickman/svelte/theme`, which stands once at the root of the application.",
    )
    // The type check of the gallery holds the same line against the component.
    const [dialog] = built.contracts
    expect(said("dialog", "Svelte")).toContain(everyOption([dialog!]).match(/import \{.*/)![0])
    // An application calls a toast. What has to stand inside the theme is the place for all of them.
    expect(said("toast", "Svelte")).toBe(
      'Write `import { toast, Toaster } from "@pickman/svelte/toast"` and put `<Toaster>` ' +
        "inside the `<Theme>` of `@pickman/svelte/theme`, which stands once at the root of the application.",
    )
    expect(said("toast", "Dart")).toBe(
      "Write `import 'package:pickman/pickman.dart';` and put `PmToaster` " +
        "inside `PmTheme`, which stands once around the application.",
    )
    expect(said("toast", "Rust")).toBe(
      "Write `use pickman_egui::{Toast, Toaster};` and use it in a context of egui that has the `Theme` " +
        "of the application, given with `Theme::default().apply(ctx)`.",
    )
  })

  test("gives each value of a movement its unit, and the share of the time behind it", () => {
    const values = (what: string) => rowOf(below(pageOf("select"), 2, "Motion"), `\`${what}\``)?.[2]
    expect(values("list.y")).toBe("0 px at 0%, 0 px at 40%, 8 px at 100%")
    expect(values("trigger.radius")).toBe("20 px at 0%, 0 px at 20%, 0 px at 40%, 20 px at 100%")
    expect(values("list.opacity")).toBe("0 at 0%, 1 at 12%, 1 at 100%")
    expect(values("list.height")).toBe("from 0 to 1 of its natural size")
  })
})
