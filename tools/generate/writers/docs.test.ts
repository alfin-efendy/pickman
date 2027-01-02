import { afterEach, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { ROOT } from "../../check/sandbox"
import { SLOW } from "../../check/slow"
import type { Loose } from "../../contracts/test/trial"
import { below, heads, headings, rowOf, rows, SECTIONS, widths } from "../docs/test/read-page"
import { readTokens } from "../tokens"
import { GENERATED_BY } from "../types"
import { write } from "./docs"

/** Where a person writes the first example of a component, for each platform. */
const EXAMPLES = {
  web: (component: string) => `web/gallery/src/components/${component}/example.svelte`,
  flutter: (component: string) => `flutter/gallery/lib/components/${component}/example.dart`,
  egui: (component: string) => `rust/gallery/src/components/${component}/example.rs`,
}

const places: string[] = []
afterEach(() => places.splice(0).forEach((place) => rmSync(place, { recursive: true, force: true })))

const save = (root: string, path: string, content: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), content)
}

/** What the writer makes of a copy of the design, with the examples of Spinner, after a change to it. */
function written(change: (root: string) => void = () => {}): Map<string, string> {
  const root = mkdtempSync(join(tmpdir(), "pickman-docs-"))
  places.push(root)
  for (const part of ["tokens", "component.schema.json", "components", "gallery"])
    cpSync(join(ROOT, "design", part), join(root, "design", part), { recursive: true })
  for (const example of Object.values(EXAMPLES)) {
    const path = example("spinner")
    save(root, path, readFileSync(join(ROOT, path), "utf8"))
  }
  change(root)
  const files = write({ root, tokens: readTokens(join(root, "design")) })
  return new Map(files.map(({ path, content }) => [path, content]))
}

const page = (files: Map<string, string>, component: string) =>
  files.get(`docs/components/${component}.md`) ?? ""

/** The page of a component after a change to its contract. */
const pageWith = (component: string, change: (contract: Loose) => void) =>
  page(
    written((root) => edit(root, component, change)),
    component,
  )

function edit(root: string, component: string, change: (contract: Loose) => void): void {
  const path = `design/components/${component}.json`
  const contract = JSON.parse(readFileSync(join(root, path), "utf8"))
  change(contract)
  save(root, path, JSON.stringify(contract))
}

describe("the documentation pages", () => {
  test("there is one for each contract, with the same sections in the same order", () => {
    const files = written()
    for (const [component, title] of [
      ["button", "Button"],
      ["spinner", "Spinner"],
      ["switch", "Switch"],
    ] as const) {
      const text = page(files, component)
      expect(text.split("\n")[0]).toBe(`<!-- ${GENERATED_BY} -->`)
      expect(headings(text, 1)).toEqual([title])
      expect({ component, sections: headings(text, 2) }).toEqual({ component, sections: SECTIONS })
      expect(headings(`${below(text, 2, "Example")}\n`, 3)).toEqual(["Svelte", "Dart", "Rust"])
    }
  })

  test("a section without content says so in one line", () => {
    const text = pageWith("spinner", (contract) => {
      for (const part of ["insteadOf", "wording", "motion", "keys", "numbers", "differences", "events"])
        delete contract[part]
      Object.assign(contract, { options: {}, parts: {}, access: { role: "none" } })
      contract.cases = [{ it: "is there", do: [], expect: { moving: false } }]
    })
    expect(headings(text, 2)).toEqual(SECTIONS)
    const said = Object.fromEntries(
      ["Parts", "Options", "Motion", "Differences between platforms", "Wording"].map((section) => [
        section,
        below(text, 2, section),
      ]),
    )
    expect(said).toEqual({
      Parts: "It has no parts of its own.",
      Options: "It has no options.",
      Motion: "Nothing in it moves.",
      "Differences between platforms": "None, apart from what the tables above say about single platforms.",
      Wording: "It has no rules for its texts.",
    })
  })
})

describe("the example of a page", () => {
  const example = (text: string, language: string) => below(below(text, 2, "Example"), 3, language)
  const turnOn = (root: string, component: string, platform: keyof typeof EXAMPLES) =>
    edit(root, component, (contract) => (contract.platforms[platform] = true))

  test("is what stands between the two marks of the first example in each gallery", () => {
    const text = page(written(), "spinner")
    expect(example(text, "Svelte")).toContain("```svelte\n<Spinner />\n```")
    expect(example(text, "Dart")).toContain("```dart\nconst PmSpinner();\n```")
    expect(example(text, "Rust")).toContain("```rust\nSpinner::new().show(ui);\n```")
    expect(text).not.toContain("example -->")
    expect(text).not.toContain("BuildContext")
  })

  test("says how to import the component, as its example does, and that it needs the theme around it", () => {
    const text = page(written(), "spinner")
    const said = (language: string) => example(text, language).split("\n")[0]!
    expect(said("Svelte")).toBe(
      'Write `import { Spinner } from "@pickman/svelte/spinner"` and use it inside the `<Theme>` ' +
        "of `@pickman/svelte/theme`, which stands once at the root of the application. " +
        '`import "@pickman/svelte/fonts.css"` beside it brings the fonts of the kit.',
    )
    expect(said("Dart")).toBe(
      "Write `import 'package:pickman/pickman.dart';` and use it inside `PmTheme`, " +
        "which stands once around the application.",
    )
    expect(said("Rust")).toBe(
      "Write `use pickman_egui::Spinner;` and use it in a context of egui that has the `Theme` " +
        "of the application, given with `Theme::default().apply(ctx)`.",
    )
    // Each file above stands in a gallery that runs, so what the page says is what works.
    for (const [platform, language] of [
      ["web", "Svelte"],
      ["flutter", "Dart"],
      ["egui", "Rust"],
    ] as const) {
      const line = said(language).split("`")[1]!
      expect(readFileSync(join(ROOT, EXAMPLES[platform]("spinner")), "utf8")).toContain(line)
    }
  })

  test("is the reason alone on a platform without code, which stands nowhere else", () => {
    const text = pageWith(
      "button",
      (contract) =>
        (contract.platforms = {
          web: "Not built yet.",
          flutter: "Not built yet.",
          egui: "A desktop has menus.",
        }),
    )
    expect(example(text, "Svelte")).toBe("Not built yet.")
    expect(example(text, "Dart")).toBe("Not built yet.")
    expect(example(text, "Rust")).toBe("A desktop has menus.")
    expect(text.split("Not built yet.")).toHaveLength(3)
    expect(text.split("A desktop has menus.")).toHaveLength(2)
  })

  test("keeps its indentation, without the one of the file around it", () => {
    const files = written((root) => {
      turnOn(root, "button", "egui")
      turnOn(root, "button", "web")
      save(
        root,
        EXAMPLES.egui("button"),
        [
          "pub fn example(ui: &mut Ui) {",
          "    // example",
          '    if Button::new("Add command").show(ui).pressed() {',
          "        add();",
          "",
          "        close();",
          "    }",
          "    // end of example",
          "}",
          "",
        ].join("\n"),
      )
      save(
        root,
        EXAMPLES.web("button"),
        '<div>\n  <!-- example -->\n    <Button\n      label="Add command"\n    />\n  <!-- end of example -->\n</div>\n',
      )
    })
    const text = page(files, "button")
    expect(example(text, "Rust")).toContain(
      '```rust\nif Button::new("Add command").show(ui).pressed() {\n    add();\n\n    close();\n}\n```',
    )
    expect(example(text, "Svelte")).toContain('```svelte\n<Button\n  label="Add command"\n/>\n```')
  })

  test("says that it is missing while the code stands and nobody has written it", () => {
    const text = page(
      written((root) => turnOn(root, "button", "flutter")),
      "button",
    )
    expect(example(text, "Dart")).toBe(
      "Its example is missing: `flutter/gallery/lib/components/button/example.dart`.",
    )
  })

  test("stops the generator when a file lacks one of the marks, with the name of the file", () => {
    const without = (mark: string) => () =>
      written((root) => {
        const path = EXAMPLES.egui("spinner")
        save(root, path, readFileSync(join(root, path), "utf8").replace(mark, ""))
      })
    const place = "rust/gallery/src/components/spinner/example.rs"
    expect(without("// example\n")).toThrow(`${place} has no line "// example"`)
    expect(without("// end of example")).toThrow(`${place} has no line "// end of example"`)
  })

  test("stops the generator when nothing stands between the marks, with the name of the file", () => {
    const holding = (between: string) => () =>
      written((root) =>
        save(
          root,
          EXAMPLES.web("spinner"),
          `<!-- example -->\n${between}<!-- end of example -->\n<Spinner />\n`,
        ),
      )
    const fault = "web/gallery/src/components/spinner/example.svelte has nothing between its two marks"
    expect(holding("")).toThrow(fault)
    expect(holding("\n  \t\n")).toThrow(fault)
    expect(holding("  <Spinner />\n")).not.toThrow()
  })
})

/** Every token that a value of a contract names, without its braces. */
const tokensIn = (value: unknown): string[] =>
  [...JSON.stringify(value).matchAll(/"\{([^}"]+)\}"/g)].map((match) => match[1]!)

/** The contract that uses every form of the schema, under the name of a component of two words. */
const everyForm = (change: (contract: Loose) => void = () => {}) =>
  page(
    written((root) => {
      const contract = JSON.parse(readFileSync(join(ROOT, "tools/contracts/test/every-form.json"), "utf8"))
      contract.name = "ToggleGroup"
      change(contract)
      save(root, "design/components/toggle-group.json", JSON.stringify(contract))
    }),
    "toggle-group",
  )

const button = JSON.parse(readFileSync(join(ROOT, "design/components/button.json"), "utf8")) as Loose

describe("the parts of a page", () => {
  const partOf = (text: string, part: string) => below(below(text, 2, "Parts"), 3, `\`${part}\``)

  test("name each value of each part by its token", () => {
    const text = page(written(), "button")
    expect(headings(below(text, 2, "Parts"), 3)).toEqual(["`control`", "`label`", "`icon`", "`spinner`"])
    for (const [part, values] of Object.entries(button.parts)) {
      const tokens = tokensIn(values)
      const missing = tokens.filter((token) => !partOf(text, part).includes(`\`${token}\``))
      expect({ part, missing }).toEqual({ part, missing: [] })
    }
    expect(tokensIn(button.parts).length).toBeGreaterThan(40)
    // Those of the motion stand in its own section.
    expect(tokensIn(button).filter((token) => !text.includes("`" + token + "`"))).toEqual([])
  })

  test("give what depends on one option in one table along its values", () => {
    const text = page(written(), "button")
    const control = partOf(text, "control")
    expect(heads(control)).toEqual([
      "| `size` | Minimum height | Padding at the sides | Gap |",
      "| Property | Value |",
      "| `variant` | Fill | Line |",
    ])
    expect(rowOf(control, "`sm`")).toEqual([
      "`sm`",
      "web and egui: `control.pointer.sm`<br>Flutter: `control.touch.sm`",
      "`space.s12`",
      "`space.s6`",
    ])
    expect(rowOf(control, "`iconSm`")?.slice(2)).toEqual(["0", "0"])
    expect(rowOf(control, "`primary`")).toEqual([
      "`primary`",
      "`color.primary.fill`<br>hover: `color.primary.hover`<br>pressed: `color.primary.pressed`",
      "`color.primary.outline`",
    ])
    expect(rowOf(control, "`ghost`")).toEqual([
      "`ghost`",
      "none<br>hover: `color.hover`<br>pressed: `color.pressed`",
      "none",
    ])
    expect(rowOf(control, "Corner radius")).toEqual(["Corner radius", "`radius.full`"])
    expect(rowOf(control, "Ring")).toEqual(["Ring", "focus: `color.ring`"])
    expect(rowOf(control, "Scale")).toEqual(["Scale", "1<br>pressed: 0.97"])
    expect(rowOf(partOf(text, "label"), "`link`")).toEqual([
      "`link`",
      "`color.primary.text`",
      "no<br>hover: yes<br>pressed: yes",
    ])
    expect(rowOf(partOf(text, "label"), "`ghost`")?.[2]).toBe("no")
  })

  test("begin with what the contract says about the part", () => {
    const track = partOf(page(written(), "spinner"), "track")
    expect(track).toStartWith("A ring in the text colour.\n\n| Property | Value |")
  })

  test("name every kind of axis in words", () => {
    const text = everyForm()
    expect(rowOf(partOf(text, "face"), "`true`")).toEqual([
      "`true`",
      "`color.primary.fill`<br>pressed: `color.primary.pressed`",
    ])
    expect(heads(partOf(text, "face"))).toContain("| `icon` | Padding at the start |")
    expect(rowOf(partOf(text, "face"), "set")).toEqual(["set", "`space.s8`"])
    expect(rowOf(partOf(text, "face"), "not set")).toEqual(["not set", "`space.s16`"])
    expect(heads(partOf(text, "row"))).toContain("| Entry | Text style | Colour |")
    expect(rowOf(partOf(text, "row"), "`action`")).toEqual([
      "`action`",
      "`text.body`",
      "`destructive` is `true`: `color.destructive.text`<br>`destructive` is `false`: `color.foreground`",
    ])
    expect(rowOf(partOf(text, "row"), "`separator`")).toEqual(["`separator`", "none", "not set"])
    expect(rowOf(partOf(text, "row"), "Underline")).toEqual(["Underline", "no"])
    expect(rowOf(partOf(text, "control"), "Minimum width")).toEqual([
      "Minimum width",
      "compact window: 160<br>wide window: 200",
    ])
    expect(rowOf(partOf(text, "mark"), "Line")?.[1]).toBe(
      "none<br>checked: `color.primary.outline`<br>mixed: `color.outline`<br>" +
        "selected: `color.foreground`<br>open: `color.mutedForeground`",
    )
  })

  test("say whether an option is there, where a value runs along it inside another one", () => {
    const text = pageWith("button", (contract) => {
      contract.parts.control.gap = { size: { sm: { icon: { set: "{space.s6}", unset: 0 } }, md: 8 } }
    })
    expect(rowOf(partOf(text, "control"), "`sm`")?.[3]).toBe("with `icon`: `space.s6`<br>without `icon`: 0")
    expect(rowOf(partOf(text, "control"), "`lg`")?.[3]).toBe("not set")
  })

  test("take set and unset for the two values of a choice where the option has them", () => {
    const text = pageWith("button", (contract) => {
      contract.options.price = { type: "enum", values: ["set", "unset"], default: "set" }
      contract.parts.icon.gap = { price: { set: 4, unset: 0 } }
      contract.parts.control.gap = { size: { sm: { price: { set: 6, unset: 0 } }, md: 8 } }
      contract.access.role = { price: { set: "button", unset: "none" } }
    })
    expect(rowOf(partOf(text, "icon"), "`set`")).toEqual(["`set`", "4"])
    expect(rowOf(partOf(text, "icon"), "`unset`")).toEqual(["`unset`", "0"])
    expect(rowOf(partOf(text, "control"), "`sm`")?.[3]).toBe("`price` is `set`: 6<br>`price` is `unset`: 0")
    expect(below(text, 2, "States and keys")).toContain(
      "as `button` (`price` is `set`), by its `accessibleName`, or else by its `label`. " +
        "It has no role while `price` is `unset`.",
    )
  })

  test("say of a part without a value that it has no look of its own", () => {
    const text = pageWith("spinner", (contract) => (contract.parts.track = {}))
    expect(partOf(text, "track")).toBe("It has no look of its own.")
  })

  test("say in which unit a length is", () => {
    expect(below(page(written(), "spinner"), 2, "Parts").split("\n\n")[0]).toContain(
      "Any other length is in px: CSS pixels on the web, logical pixels in Flutter and points in egui. " +
        "It is the size at a text size of 100%: icons and Spinners grow with the text.",
    )
  })
})

describe("the options of a page", () => {
  const optionsOf = (text: string) => below(text, 2, "Options")
  /** The first table of the section, which is that of the options themselves. */
  const own = (text: string) => optionsOf(text).split("\n\n")[0]!

  test("name each option with its type, its default and its platforms", () => {
    const text = page(written(), "button")
    expect(heads(own(text))).toEqual(["| Option | Type | Default | Platforms | Notes |"])
    expect(rows(own(text)).map((cells) => cells.slice(0, 4))).toEqual([
      ["`label`", "string", "required", "all"],
      ["`accessibleName`", "string", "none", "all"],
      [
        "`variant`",
        "`primary`, `secondary`, `outline`, `ghost`, `destructive` or `link`",
        "`primary`",
        "all",
      ],
      ["`size`", "`sm`, `md`, `lg`, `iconSm`, `icon` or `iconLg`", "`md`", "all"],
      ["`icon`", "icon", "none", "all"],
      ["`iconEnd`", "icon", "none", "all"],
      ["`loading`", "boolean", "`false`", "all"],
      ["`disabled`", "boolean", "`false`", "all"],
      ["`href`", "string", "none", "web"],
      ["`type`", "`button`, `submit` or `reset`", "`button`", "web"],
    ])
    expect(rowOf(own(text), "`icon`")?.[4]).toBe("Before the label. Required in the icon sizes.")
  })

  test("name the event of an option beside it, and the other events in a table", () => {
    const files = written()
    expect(rowOf(own(page(files, "switch")), "`checked`")?.[4]).toBe("A change fires `onCheckedChange`.")
    expect(optionsOf(page(files, "switch"))).not.toContain("### Events")
    expect(rows(below(page(files, "button"), 3, "Events"))).toEqual([
      ["`onPress`", "A click, a tap, Enter or Space, unless the button is disabled or loading."],
    ])
  })

  test("give the entries of a list and the fields of a group a table of their own", () => {
    const text = optionsOf(everyForm())
    expect(rowOf(text, "`label`")?.slice(1)).toEqual([
      "string",
      "required, unless a Field gives it",
      "all",
      "Its name.",
    ])
    expect(rowOf(text, "`items`")?.slice(1, 3)).toEqual(["list of entries", "required"])
    expect(rowOf(text, "`value`")?.slice(1)).toEqual([
      "entry",
      "`null`",
      "all",
      "A change fires `onValueChange`.",
    ])
    expect(rowOf(text, "`undo`")?.[1]).toBe("group of fields")
    expect(headings(text, 3)).toEqual([
      "Contents",
      "Entries of `items`",
      "Entries of `options` in `radio`",
      "Fields of `undo`",
      "Events",
    ])

    const items = below(text, 3, "Entries of `items`")
    expect(heads(items)).toEqual(["| Entry | Field | Type | Default | Platforms | Notes |"])
    expect(rows(items).map((cells) => cells.slice(0, 4))).toEqual([
      ["`action`", "`label`", "string", "required"],
      ["`action`", "`icon`", "icon", "none"],
      ["`action`", "`destructive`", "boolean", "`false`"],
      ["`action`", "`onPress`", "event", "none"],
      ["`radio`", "`value`", "string", "none"],
      ["`radio`", "`options`", "list of entries", "none"],
      ["`submenu`", "`label`", "string", "required"],
      ["`submenu`", "`items`", "list, with the entries of `items`", "none"],
      ["`separator`", "no fields", "", ""],
    ])
    expect(rowOf(items, "`radio`")?.[5]).toBe("A change fires `onValueChange`.")
    // A list with one kind of entry needs no column for it.
    const options = below(text, 3, "Entries of `options` in `radio`")
    expect(heads(options)).toEqual(["| Field | Type | Default | Platforms | Notes |"])
    expect(rows(options).map(([field]) => field)).toEqual(["`value`", "`label`", "`disabled`"])
    expect(rows(below(text, 3, "Fields of `undo`")).map(([field]) => field)).toEqual(["`label`", "`onPress`"])
  })

  test("explain what the reader cannot take from the table, and nothing that it does not hold", () => {
    const spinner = optionsOf(page(written(), "spinner"))
    expect(spinner).toContain(
      '- The value `sm` of `size` is `"sm"` in Svelte, `PmSpinnerSize.sm` in Dart and `SpinnerSize::Sm` in Rust.',
    )
    // These names, and those of an icon below, are what the platforms really have.
    for (const file of [
      "flutter/pickman/lib/src/spinner/look.g.dart",
      "rust/crates/egui/src/components/spinner/look.rs",
    ])
      expect(readFileSync(join(ROOT, file), "utf8")).toMatch(/enum (Pm)?SpinnerSize \{\s+(sm|Sm)/)
    for (const words of ["snake case", "An icon", "Content", "type entry", "A control", "event"])
      expect({ words, said: spinner.includes(words) }).toEqual({ words, said: false })

    const button = optionsOf(page(written(), "button"))
    expect(button).toContain("- Rust writes the names in snake case, such as `accessible_name`.")
    expect(button).toContain(
      "- In Rust, an event is a method of the answer that `show` gives: `pressed()` for `onPress`.",
    )
    expect(button).toContain(
      '- An icon of the kit is `"eye"` in Svelte, `PmIcon(PmIcons.eye)` in Dart and `Icon::Eye` in Rust. ' +
        "An icon of the application is a snippet, a widget or a closure that draws.",
    )
    for (const [file, name] of [
      ["web/svelte/src/tokens/icons.ts", '"eye"'],
      ["flutter/pickman/lib/src/tokens/icons.dart", "PmIconData eye ="],
      ["rust/crates/tokens/src/icons.rs", "Icon::Eye"],
    ] as const)
      expect(readFileSync(join(ROOT, file), "utf8")).toContain(name)

    const every = optionsOf(everyForm())
    expect(every).toContain(
      "- In Svelte, `trigger` is no property. The table below Contents says how each language takes it.",
    )
    expect(every).toContain(
      "- In Rust, an event is a method of the answer that `show` gives: `changed()` for `onValueChange`, " +
        "`pressed_changed()` for `onPressedChange`, `submitted()` for `onSubmit`, " +
        "`entry_pressed()` for `onPress` of an entry, `entry_value_changed()` for `onValueChange` of an entry " +
        "and `undo_pressed()` for `onPress` of `undo`. " +
        "It is no field of an entry or `undo` there, and the method of an entry says which one it was.",
    )
    expect(every).toContain(
      "- An option of the type entry holds the `value` of the chosen entry, or null when nothing is chosen. While `multiple` is on, it holds a list of them.",
    )
    expect(every).toContain(
      "- A control is named by the id of its element in Svelte, its `FocusNode` in Dart and its `egui::Id` in Rust.",
    )
    // An event is no name that Rust writes in snake case, and neither is an option that it does not have.
    expect(every).not.toContain("snake case")
    const webOnly = pageWith("spinner", (contract) => {
      contract.options.formAction = { type: "string", only: ["web"] }
    })
    expect(optionsOf(webOnly)).not.toContain("snake case")
    expect(optionsOf(page(written(), "switch"))).toContain(
      "- In Rust, an event is a method of the answer that `show` gives: `changed()` for `onCheckedChange`.",
    )
    expect(optionsOf(page(written(), "switch"))).toContain(
      "- The event of an option carries its new value. It fires when the component changes the option, and not when the application sets it.",
    )
  })
})

describe("the states and the keys of a page", () => {
  const statesOf = (text: string) => below(text, 2, "States and keys")

  test("name every key of the contract", () => {
    const text = statesOf(page(written(), "button"))
    expect(heads(text)).toEqual(["| Key | What it does | Platforms |"])
    expect(rows(text)).toEqual([["`Enter`, `Space`", "Presses it.", "all"]])
    expect(rows(statesOf(everyForm()))).toContainEqual(["`Escape`", "Closes it.", "web and egui"])
    expect(statesOf(page(written(), "spinner"))).toContain("It reacts to no key.")
  })

  test("name the role, the name, the states and the press area", () => {
    const text = statesOf(page(written(), "button"))
    expect(text.split("\n").filter((line) => line.startsWith("- "))).toEqual([
      "- A screen reader announces it as `button`, by its `accessibleName`, or else by its `label`.",
      "- A screen reader announces the states disabled and busy.",
      "- Its look changes in the states hover, pressed, focus and disabled.",
      "- Its press area is at least 24 by 24 (web and egui) and 48 by 48 (Flutter).",
    ])
    expect(statesOf(page(written(), "switch"))).toContain(
      "- Its look changes in the states checked, pressed, focus and disabled.",
    )
    expect(statesOf(page(written(), "spinner"))).toBe(
      "- A screen reader announces it as `status`, by its `label`.\n- It has no states.\n\nIt reacts to no key.",
    )
  })

  test("name what else a contract holds: a role that an option chooses, parts with a role, numbers", () => {
    const text = statesOf(everyForm())
    expect(text).toContain(
      "- A screen reader announces it as `group` (`multiple` is `true`) or `radiogroup` (`multiple` is `false`), " +
        "by its `label`, or else by its `name`.",
    )
    expect(rowOf(text, "`row`")).toEqual([
      "`row`",
      "`menuitem` (`action`)<br>`menuitemradio` (`radio`)<br>`menuitem` (`submenu`)<br>`separator` (`separator`)",
      "`label`",
      "checked and expanded",
    ])
    expect(rowOf(text, "`face`")).toEqual(["`face`", "`button`", "none", "none"])
    expect(rowOf(text, "`opensAfter`")).toEqual([
      "`opensAfter`",
      "120 ms",
      "web and egui",
      "The pointer rests on the trigger.",
    ])
    expect(rowOf(text, "`dragSpeed`")?.slice(1, 3)).toEqual(["900 px/s", "Flutter"])
    expect(rowOf(text, "`smaller`")?.[1]).toBe("0.05 of the whole")
    expect(rowOf(text, "`pageRows`")?.[1]).toBe("10")
  })

  test("say of a component without a role, a name and states that it has none", () => {
    const text = pageWith("spinner", (contract) => (contract.access = { role: "none" }))
    expect(statesOf(text)).toStartWith(
      "- A screen reader gets no role and no name for it.\n- It has no states.\n",
    )
    const first = (access: Loose) =>
      statesOf(pageWith("spinner", (contract) => (contract.access = access))).split("\n")[0]
    expect(first({ role: "separator" })).toBe(
      "- A screen reader announces it as `separator`. It has no name of its own.",
    )
    expect(first({ role: "none", name: "label" })).toBe(
      "- A screen reader gets no role for it. Its name is its `label`.",
    )
    const bySize = (sm: string, md: string, lg: string) => ({ role: { size: { sm, md, lg } }, name: "label" })
    expect(first(bySize("none", "status", "none"))).toBe(
      "- A screen reader announces it as `status` (`size` is `md`), by its `label`. " +
        "It has no role while `size` is `sm` or while `size` is `lg`.",
    )
    expect(first(bySize("none", "none", "none"))).toBe(first({ role: "none", name: "label" }))
  })
})

describe("the motion of a page", () => {
  const motionOf = (text: string) => below(text, 2, "Motion")

  test("names what moves, when, between which values, how, and what stays under reduced motion", () => {
    const spinner = motionOf(page(written(), "spinner"))
    expect(heads(spinner)).toEqual([
      "| What moves | When | Values | How | Under reduced motion | Platforms |",
    ])
    expect(rows(spinner)).toEqual([
      [
        "`spinner.turn`",
        "always, a full turn in degrees",
        "from 0 to 360",
        "1000 ms, linear, in a loop",
        "gives way to the pulse of Spinner",
        "all",
      ],
      [
        "`spinner.opacity`",
        "under reduced motion, instead of the turn",
        "1, 0.4, 1",
        "1400 ms on `motion.curve.inOut`, in a loop",
        "keeps moving",
        "all",
      ],
    ])
    const button = motionOf(page(written(), "button"))
    expect(rowOf(button, "`control.scale`")?.slice(2, 5)).toEqual([
      "to its new value",
      "spring `motion.spring.press`",
      "jumps to its end",
    ])
    // A colour keeps its motion where the contract says nothing.
    expect(rowOf(button, "`control.fill`")?.slice(3, 5)).toEqual([
      "`motion.duration.d160` on `motion.curve.standard`",
      "keeps moving",
    ])
    expect(rowOf(button, "`spinner.width`")?.[2]).toBe("from 0 to 1 of its natural size")
  })

  test("names a condition, a spring of its own, a delay, a movement that follows and a platform", () => {
    const text = motionOf(everyForm())
    expect(rowOf(text, "`mark.x`")?.slice(1, 5)).toEqual([
      "value changes, while `multiple` is `false`",
      "from 0 to 20 px",
      "spring with stiffness 800, damping 80 and mass 4",
      "jumps to its end",
    ])
    expect(rowOf(text, "`control.x`")?.slice(2, 4)).toEqual([
      "0, -6, 6, -4, 4, -2, 0 px",
      "450 ms, linear, after 40 ms",
    ])
    expect(rowOf(text, "`face.opacity`")?.slice(2)).toEqual([
      "0 at 0%, 1 at 12%, 1 at 100%",
      "follows `face.height`",
      "keeps moving",
      "web and egui",
    ])
  })

  test("says where a movement begins or ends when the contract names only that", () => {
    const text = everyForm((contract) => {
      contract.motion = [
        { what: "mark.scale", when: "it opens", from: 0.7, spring: "{motion.spring.press}" },
        { what: "mark.opacity", when: "it closes", to: 0, duration: 120, curve: "linear" },
        {
          what: "mark.height",
          when: "it opens",
          follows: "mark.scale",
          unit: "share",
          values: [0, 1],
          at: [0.125, 1],
        },
      ]
    })
    expect(rowOf(text, "`mark.height`")?.[2]).toBe(
      "0 of its natural size at 12.5%, 1 of its natural size at 100%",
    )
    expect(rowOf(text, "`mark.scale`")?.[2]).toBe("from 0.7")
    expect(rowOf(text, "`mark.opacity`")?.[2]).toBe("to 0")
  })
})

describe("a text of a contract", () => {
  test("with a `|` breaks no table, in no column", () => {
    const text = pageWith("button", (contract) => {
      contract.options.label.about = "Yes | no, or `a | b`."
      contract.options.accessibleName.default = "On | off"
      contract.keys[0].does = "Presses | lets go."
      contract.events.onPress = "A click | a tap."
      contract.motion[0].when = "pressed | released"
    })
    expect(rowOf(below(text, 2, "Options"), "`label`")).toEqual([
      "`label`",
      "string",
      "required",
      "all",
      "Yes | no, or `a | b`.",
    ])
    expect(rowOf(text, "`accessibleName`")?.[2]).toBe('`"On | off"`')
    expect(rowOf(text, "`Enter`, `Space`")?.[1]).toBe("Presses | lets go.")
    expect(rowOf(text, "`onPress`")?.[1]).toBe("A click | a tap.")
    expect(rowOf(text, "`control.scale`")?.[1]).toBe("pressed | released")
    // Every row of every table has as many cells as its head.
    expect(widths(text).filter((each) => each.length !== 1)).toEqual([])
  })

  test("is shown as it stands: Markdown takes nothing of it for its own", () => {
    const text = pageWith("button", (contract) => {
      contract.use = "Goes into <form> as *one* value, never as `<b>*</b>`."
      contract.wording = ["Write <kbd> with\ncare."]
      contract.options.label.about = "Inside <title>."
    })
    expect(below(text, 2, "Use and alternatives")).toStartWith(
      "Goes into \\<form> as \\*one\\* value, never as `<b>*</b>`.\n",
    )
    expect(below(text, 2, "Wording")).toBe("- Write \\<kbd> with care.")
    expect(rowOf(below(text, 2, "Options"), "`label`")?.[4]).toBe("Inside \\<title>.")
  })

  test("is what a reader sees, wherever it stands, also as the reason of a platform", () => {
    const texts = [
      "Only a browser has <select>.",
      "_Never_, __never__ and *never*.",
      "See [this](x) and ![that](y).",
      "Write &lt; or &#60; there.",
      "It was ~~old~~.",
      "A lone ` or \\ stays.",
      "<!-- This too. -->",
      "- No list.",
      "+ No list.",
      "[ ] No task.",
      "1. No number.",
      "# No heading.",
      "> No quote.",
    ]
    const encoded = (words: string) =>
      words.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    const wrong = texts.flatMap((words) => {
      const text = pageWith("button", (contract) => {
        contract.platforms.egui = words
        contract.use = words
        contract.wording = [words]
        contract.differences = { web: [words] }
        contract.options.label.about = words
      })
      const html = Bun.markdown.html(text, { tables: true, strikethrough: true, tasklists: true })
      const shown = encoded(words)
      const places = {
        "the use and the reason": html.split(`<p>${shown}</p>`).length === 3,
        "the wording": html.includes(`<li>${shown}</li>`),
        "the differences": html.includes(`<li><strong>web</strong>: ${shown}</li>`),
        "an option": html.includes(`<td>${shown}</td>`),
      }
      return Object.entries(places).flatMap(([place, right]) => (right ? [] : [`${place}: ${words}`]))
    })
    expect(wrong).toEqual([])
  })

  test("keeps what Markdown takes for nothing, so that the page reads well as it is", () => {
    const plain = 'Save & close snake_case at 5 - 3 = 2, item #1 of "x" > y.'
    const text = pageWith("button", (contract) => (contract.wording = [plain]))
    expect(below(text, 2, "Wording")).toBe(`- ${plain}`)
  })
})

describe("the copies of a page in the packages", () => {
  const FOLDERS = ["docs/components", "web/svelte/docs", "flutter/pickman/docs", "rust/crates/egui/docs"]

  test("each package holds the page of every component, built or not", () => {
    const files = written()
    const names = readdirSync(join(ROOT, "design", "components")).map((file) => file.replace(".json", ".md"))
    expect(names.length).toBeGreaterThanOrEqual(3)
    expect([...files.keys()].sort()).toEqual(
      FOLDERS.flatMap((folder) => names.map((name) => `${folder}/${name}`)).sort(),
    )
    for (const name of names)
      for (const folder of FOLDERS)
        expect({
          folder,
          name,
          same: files.get(`${folder}/${name}`) === page(files, name.slice(0, -3)),
        }).toEqual({ folder, name, same: true })
  })

  /** What git makes of two versions of a file with one origin. It throws where they conflict. */
  function merged(ours: string, base: string, theirs: string): string {
    const place = mkdtempSync(join(tmpdir(), "pickman-merge-"))
    places.push(place)
    for (const [name, content] of Object.entries({ ours, base, theirs })) save(place, name, content)
    const ran = Bun.spawnSync(["git", "merge-file", "-p", "ours", "base", "theirs"], { cwd: place })
    const text = ran.stdout.toString()
    if (ran.exitCode !== 0) throw new Error(`git merge-file ends with ${ran.exitCode}:\n${text}`)
    return text
  }

  test(
    "three branches that each build one platform merge without a conflict, in any order",
    () => {
      const own = {
        web: '<!-- example -->\n<Switch label="Reduce motion" bind:checked />\n<!-- end of example -->\n',
        flutter:
          "    // example\n    PmSwitch(\n      label: 'Reduce motion',\n      checked: reduced,\n    );\n// end of example\n",
        egui: '    // example\n    Switch::new("Reduce motion", reduced).show(ui);\n    // end of example\n',
      }
      type Platform = keyof typeof own
      /** The page of Switch. Its copies hold the same bytes, so what git makes of it, it makes of them. */
      const built = (...platforms: Platform[]): string => {
        const files = written((root) => {
          for (const platform of platforms) {
            edit(root, "switch", (contract) => (contract.platforms[platform] = true))
            save(root, EXAMPLES[platform]("switch"), own[platform])
          }
        })
        const copies = new Set(FOLDERS.map((folder) => files.get(`${folder}/switch.md`)))
        expect({ platforms, versions: copies.size }).toEqual({ platforms, versions: 1 })
        return page(files, "switch")
      }
      const base = built()
      const branches = { web: built("web"), flutter: built("flutter"), egui: built("egui") }
      const all = built("web", "flutter", "egui")
      expect(all).toContain("<Switch label")
      expect(all).not.toContain("Not built yet.")

      for (const order of [
        ["web", "flutter", "egui"],
        ["web", "egui", "flutter"],
        ["flutter", "web", "egui"],
        ["flutter", "egui", "web"],
        ["egui", "web", "flutter"],
        ["egui", "flutter", "web"],
      ] as const) {
        const [first, ...rest] = order
        // The first branch meets a base that nobody has changed, so its page is taken as it stands.
        const text = rest.reduce((ours, next) => merged(ours, base, branches[next]), branches[first])
        expect({ order, text }).toEqual({ order, text: all })
      }
    },
    SLOW,
  )
})
