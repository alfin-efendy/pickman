// The pages of components whose contracts nobody has written yet, from the trial contracts in test/.
// The three first contracts have no content, no role that depends on an option and no entries, so a
// page that is right for them says little about these.

import { afterAll, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { ROOT } from "../../check/sandbox"
import { componentNamed } from "../../contracts/names"
import { readContracts } from "../../contracts/read"
import type { Loose } from "../../contracts/test/trial"
import { lookOf } from "../look/egui/look"
import { modelOf } from "../look/egui/model"
import { mountsOf } from "../look/egui/mounts"
import { mountOf } from "../look/flutter/mounts"
import { typesOf as dartTypes } from "../look/flutter/types"
import { everyOption } from "../look/svelte/every-option"
import { typesOf as svelteTypes } from "../look/svelte/types"
import { readTokens } from "../tokens"
import { write } from "../writers/docs"
import { below, heads, headings, rowOf, rows, SECTIONS, widths } from "./test/read-page"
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
const optionsOf = (file: string) => below(pageOf(file), 2, "Options")
const contentsOf = (file: string) => below(optionsOf(file), 3, "Contents")

describe("the page of a component to come", () => {
  test("has every section and sound tables", () => {
    expect(contracts).toHaveLength(13)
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
    const fonts = '`import "@pickman/svelte/fonts.css"` beside it brings the fonts of the kit.'
    expect(said("dialog", "Svelte")).toBe(
      'Write `import { Dialog, DialogTitle, DialogDescription, DialogContent, DialogActions, DialogTrigger } from "@pickman/svelte/dialog"` ' +
        "and use it inside the `<Theme>` of `@pickman/svelte/theme`, which stands once at the root of the application. " +
        fonts,
    )
    // The type check of the gallery holds the same line against the component.
    const [dialog] = built.contracts
    expect(said("dialog", "Svelte")).toContain(everyOption([dialog!]).match(/import \{.*/)![0])
    // An application calls a toast. What has to stand inside the theme is the place for all of them.
    expect(said("toast", "Svelte")).toBe(
      'Write `import { toast, Toaster } from "@pickman/svelte/toast"` and put `<Toaster>` ' +
        "inside the `<Theme>` of `@pickman/svelte/theme`, which stands once at the root of the application. " +
        fonts,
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

  test("gives the way of each content in every language, and of a text that Svelte takes apart", () => {
    expect(heads(contentsOf("card"))).toEqual(["| Option | Svelte | Dart | Rust |"])
    expect(rows(contentsOf("card"))).toEqual([
      ["`action`", "inside `<CardAction>`", "`action`, a `Widget`", "the method `action`, with a closure"],
      ["`content`", "between the tags of `<Card>`", "`content`, a `Widget`", "the closure given to `show`"],
      ["`footer`", "inside `<CardFooter>`", "`footer`, a `Widget`", "the method `footer`, with a closure"],
    ])
    expect(optionsOf("card")).toContain("- Content is what the application draws.")
    expect(optionsOf("card")).toContain(
      "- In Svelte, `action`, `content` and `footer` are no properties. " +
        "The table below Contents says how each language takes them.",
    )
    expect(rows(contentsOf("dialog"))).toEqual([
      ["`title`", "inside `<DialogTitle>`", "`title`, a `String`", "in `Dialog::new(…)`"],
      [
        "`description`",
        "inside `<DialogDescription>`",
        "`description`, a `String`",
        "the method `description`",
      ],
      ["`content`", "inside `<DialogContent>`", "`content`, a `Widget`", "the closure given to `show`"],
      [
        "`actions`",
        "inside `<DialogActions>`",
        "`actions`, a `List<Widget>`",
        "the method `actions`, with a closure",
      ],
      [
        "`trigger`",
        "inside `<DialogTrigger>`",
        "`trigger`, a `Widget`",
        "the method `trigger`, with a closure",
      ],
    ])
    // The control of a Field and the input of an Input Group are what these two are about.
    expect(rows(contentsOf("field"))).toEqual([
      ["`control`", "between the tags of `<Field>`", "`control`, a `Widget`", "the closure given to `show`"],
    ])
    expect(rows(contentsOf("input-group")).map(([option, svelte, dart]) => [option, svelte, dart])).toEqual([
      ["`input`", "between the tags of `<InputGroup>`", "`input`, a `Widget`"],
      ["`startButtons`", "inside `<InputGroupStartButtons>`", "`startButtons`, a `List<Widget>`"],
      ["`endButtons`", "inside `<InputGroupEndButtons>`", "`endButtons`, a `List<Widget>`"],
    ])
    expect(rowOf(contentsOf("input-group"), "`endButtons`")?.[3]).toBe(
      "the method `end_buttons`, with a closure",
    )
    // A title is a property wherever Svelte does not take it apart.
    expect(optionsOf("toast")).not.toContain("no propert")
    for (const file of ["badge", "separator", "typography", "toast", "tabs", "select"])
      expect({ file, has: headings(optionsOf(file), 3).includes("Contents") }).toEqual({ file, has: false })
  })

  test("says of a content inside an entry what it is in each language", () => {
    expect(optionsOf("tabs")).toContain(
      "- The field `content` is a snippet in Svelte, a `Widget` in Dart and a closure in Rust.",
    )
    for (const file of ["card", "dialog", "select"]) expect(optionsOf(file)).not.toContain("- The field")
  })

  test("names every event as Rust has it, also those of an entry and of a group", () => {
    const events = (file: string) =>
      optionsOf(file)
        .split("\n")
        .find((line) => line.startsWith("- In Rust, an event"))
    expect(events("dropdown-menu")).toBe(
      "- In Rust, an event is a method of the answer that `show` gives: `open_changed()` for `onOpenChange`, " +
        "`entry_pressed()` for `onPress` of an entry, `entry_checked_changed()` for `onCheckedChange` of an entry " +
        "and `entry_value_changed()` for `onValueChange` of an entry. " +
        "It is no field of an entry there, and the method of an entry says which one it was.",
    )
    expect(events("select")).toBe(
      "- In Rust, an event is a method of the answer that `show` gives: " +
        "`changed()` for `onValueChange` and `open_changed()` for `onOpenChange`.",
    )
    // Nobody shows a toast, so its answer has a name.
    expect(events("toast")).toBe(
      "- In Rust, an event is a method of a `ToastAnswer`: `action_pressed()` for `onPress` of `action`. " +
        "It is no field of `action` there.",
    )
    expect(events("card")).toBeUndefined()
  })

  test("says that several choices are a form of their own in Dart and Rust, and no option there", () => {
    const said = (languages: string, forms: string) =>
      `- In ${languages}, \`multiple\` is no option but a form of its own: ${forms}.\n`
    expect(optionsOf("toggle-group")).toContain(
      said("Dart and Rust", "`PmToggleGroup.multiple(…)` and `ToggleGroup::multiple(…)`"),
    )
    // The generator writes these two forms, and hands `multiple` to neither.
    const group = contracts.find(({ name }) => name === "ToggleGroup")!
    const dart = mountOf(dartTypes(group))
    expect(dart).toContain("return PmToggleGroup.multiple(")
    expect(dart).not.toContain("multiple: ")
    const rust = mountsOf(modelOf(group))
    expect(rust).toContain(" ToggleGroup::multiple(")
    expect(rust).not.toContain("component.multiple(")

    const platforms = { web: "Not built yet.", flutter: "Not built yet.", egui: "A desktop has menus." }
    const withoutRust = written({ "toggle-group": { ...TO_COME["toggle-group"], platforms } })
    expect(below(withoutRust.pageOf("toggle-group"), 2, "Options")).toContain(
      said("Dart", "`PmToggleGroup.multiple(…)`"),
    )
    const others = Object.keys(TO_COME).filter((file) => file !== "toggle-group")
    expect(others.filter((file) => optionsOf(file).includes("a form of its own"))).toEqual([])
  })

  // What the generator writes for the platforms from the same contracts, held against their pages.
  describe("agrees with what the generator writes", () => {
    /** For each contract, the name and the cell of one language in each row of its contents. */
    const said = (language: 1 | 2 | 3) =>
      contracts.map((contract) => ({
        contract,
        file: componentNamed(contract.name)!.file,
        cells: rows(contentsOf(componentNamed(contract.name)!.file)).map(
          (cells) => [cells[0]!.slice(1, -1), cells[language]!] as const,
        ),
      }))

    test("for Svelte: what its types refuse as a property is given as the component that they name", () => {
      for (const { contract, file, cells } of said(1)) {
        const types = svelteTypes(contract).join("\n")
        const given = [...types.matchAll(/Given as `(<\w+>)`\.[^?]*\n {2}(\w+)\?: never/g)]
        const inside = cells.filter(([, cell]) => cell !== `between the tags of \`<${contract.name}>\``)
        expect({ file, inside }).toEqual({
          file,
          inside: given.map(([, piece, name]) => [name!, `inside \`${piece}\``]),
        })
        const needsTags = inside.length < cells.length
        if (needsTags) expect(types).toMatch(/\n {2}children\??: Snippet/)
      }
    })

    test("for Dart: each content is a parameter of that name and that type", () => {
      for (const { contract, file, cells } of said(2)) {
        const mount = mountOf(dartTypes(contract))
        const taken = [...mount.matchAll(/^ {2}(?:required )?((?:List<)?Widget>?)\?? (\w+),$/gm)]
        expect({ file, cells: cells.filter(([, cell]) => cell.includes("Widget")) }).toEqual({
          file,
          cells: taken.map(([, type, name]) => [name!, `\`${name}\`, a \`${type}\``]),
        })
        for (const [name] of cells) expect(mount).toContain(`\n    ${name}: `)
      }
    })

    test("for Rust: each content is a method or the closure of show, and each event a method of the answer", () => {
      for (const { contract, file, cells } of said(3)) {
        const model = modelOf(contract)
        const mount = mountsOf(model)
        for (const [name, cell] of cells) {
          const [, method] = cell.match(/^the method `(\w+)`/) ?? []
          const call = method
            ? `component = component.${method}(${method});`
            : cell === "the closure given to `show`"
              ? new RegExp(`component\\.show\\(ui, (?:${name}|.*\\{ ${name}\\(ui\\); \\})\\)`)
              : `${cell.slice("in `".length, -"(…)`".length)}(options.needed("${name}"`
          expect(mount).toMatch(call)
        }
        const answer = lookOf(model).split(`impl ${contract.name}Answer {`)[1]?.split("\n}")[0] ?? ""
        const note = optionsOf(file).match(/^- In Rust, an event is .*/m)?.[0] ?? ""
        expect({ file, methods: [...note.matchAll(/`(\w+)\(\)` for/g)].map(([, method]) => method) }).toEqual(
          {
            file,
            methods: [...answer.matchAll(/pub fn (\w+)\(&self\)/g)].map(([, method]) => method),
          },
        )
      }
    })
  })

  test("leaves out a language that the component never has, and says where an option is not there", () => {
    const { pageOf } = written({
      popover: {
        ...TO_COME["popover"],
        platforms: { web: "Not built yet.", flutter: "Not built yet.", egui: "A desktop has panels." },
        options: { ...TO_COME["popover"].options, footer: { type: "content", only: ["flutter"] } },
      },
    })
    const options = below(pageOf("popover"), 2, "Options")
    expect(heads(below(options, 3, "Contents"))).toEqual(["| Option | Svelte | Dart |"])
    expect(rowOf(below(options, 3, "Contents"), "`footer`")).toEqual([
      "`footer`",
      "not there",
      "`footer`, a `Widget`",
    ])
    expect(options).toContain("- In Svelte, `trigger` and `content` are no properties.")
    expect(options).not.toContain("In Rust, an event")
  })

  test("gives each value of a movement its unit, and the share of the time behind it", () => {
    const values = (what: string) => rowOf(below(pageOf("select"), 2, "Motion"), `\`${what}\``)?.[2]
    expect(values("list.y")).toBe("0 px at 0%, 0 px at 40%, 8 px at 100%")
    expect(values("trigger.radius")).toBe("20 px at 0%, 0 px at 20%, 0 px at 40%, 20 px at 100%")
    expect(values("list.opacity")).toBe("0 at 0%, 1 at 12%, 1 at 100%")
    expect(values("list.height")).toBe("from 0 to 1 of its natural size")
  })
})
