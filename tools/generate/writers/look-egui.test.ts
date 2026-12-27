// The writer of the egui looks, judged by the Rust compiler: what it writes is built in a small copy
// of the workspace below rust/target/, and the tests of that copy read it value by value.

import { describe, expect, test } from "bun:test"
import { readdirSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../../check/needs"
import { ROOT } from "../../check/sandbox"
import { SLOW } from "../../check/slow"
import { start } from "../../check/tool"
import { readContract, readDesign } from "../../contracts/read"
import type { Contract } from "../../contracts/types"
import { readTokens } from "../tokens"
import {
  cargo,
  contractIn,
  EXAMPLE,
  everyForm,
  page,
  source,
  toggleGroup,
  trial,
} from "../look/egui/test/trial"
import { filesOf, write } from "./look-egui"

const testWithCargo = testNeeding("cargo")

const onEgui = (contract: Contract): Contract => ({
  ...contract,
  platforms: { ...contract.platforms, egui: true },
})

const button = () => onEgui(contractIn("design/components/button.json"))

/** One written file, by the end of its path. */
function fileOf(contracts: Contract[], path: string): string {
  const galleries = new Map(contracts.map(({ name }) => [name, page("first")]))
  const found = filesOf(contracts, galleries).find((file) => file.path.endsWith(path))
  return found?.content ?? `${path} was not written`
}

const LOOK = "rust/crates/egui/src/components/toggle_group/look.rs"
const GROUP = "rust/crates/egui/src/components/toggle_group.rs"
const PAGES = "rust/gallery/src/components/toggle_group"

/** The trial with the test contract and its component. All tests of that contract build this one. */
const group = (name: string, more: Record<string, string> = {}): string =>
  trial(name, [everyForm()], new Map([["ToggleGroup", page("first")]]), {
    [GROUP]: `${toggleGroup()}\n#[cfg(test)]\nmod tests;\n`,
    [GROUP.replace(".rs", "/tests.rs")]: source("tools/generate/look/egui/test/toggle_group_tests.rs"),
    [`${PAGES}/example.rs`]: EXAMPLE,
    [`${PAGES}/menu.rs`]: source("tools/generate/look/egui/test/toggle_group_menu.rs"),
    "rust/crates/egui/tests/it/main.rs": "mod components;\n",
    "rust/crates/egui/tests/it/toggle_group.rs": "#[test]\nfn stands_beside_the_list() {}\n",
    "rust/gallery/tests/it/main.rs":
      'mod cases;\n\nfn run_cases(name: &str) {\n    assert_eq!(name, "toggle-group");\n}\n',
    ...more,
  })

const passes = (ran: { code: number | null; text: string }) =>
  expect({ code: ran.code, text: ran.code === 0 ? "" : ran.text }).toEqual({ code: 0, text: "" })

describe("the files that the writer gives for the test contract", () => {
  testWithCargo(
    "hold every option, branch, movement and number of it, and compile without a warning",
    () => {
      const place = group("every-form")
      const clippy = cargo(place, "clippy", "--workspace", "--lib")
      passes(clippy)
      const ran = cargo(place, "test", "--package", "pickman-egui", "--lib", "toggle_group")
      passes(ran)
      // Cargo ends with 0 as well when it finds no test.
      expect(ran.text).toMatch(/test result: ok\. (?!0 passed)\d+ passed/)
    },
    SLOW,
  )

  testWithCargo(
    "mount the component from the options of a case and name each event as the case does",
    () => {
      const ran = cargo(group("every-form"), "test", "--package", "pickman-gallery", "--lib", "menu")
      passes(ran)
      expect(ran.text).toMatch(/test result: ok\. (?!0 passed)\d+ passed/)
    },
    SLOW,
  )

  testWithCargo(
    "give both test binaries one test of the component, which cargo finds under its name",
    () => {
      const ran = cargo(group("every-form"), "test", "--workspace", "--test", "it")
      passes(ran)
      expect(ran.text).toContain("test components::toggle_group::stands_beside_the_list ... ok")
      expect(ran.text).toContain("test cases::toggle_group ... ok")
    },
    SLOW,
  )

  testWithCargo(
    "take one text or none in `new` and a list in `multiple`, and nothing else",
    () => {
      const example = (made: string, value: string) =>
        [
          "fn main() {",
          `    let mut value: ${value} = Default::default();`,
          `    let _ = pickman_egui::ToggleGroup::${made}(Vec::new(), &mut value);`,
          "}",
          "",
        ].join("\n")
      const at = (name: string) => `rust/crates/egui/examples/${name}.rs`
      const place = group("two-forms", {
        [at("one")]: example("new", "Option<String>"),
        [at("several")]: example("multiple", "Vec<String>"),
        [at("list_for_one")]: example("new", "Vec<String>"),
        [at("one_for_list")]: example("multiple", "Option<String>"),
      })
      const build = (name: string) => cargo(place, "check", "--package", "pickman-egui", "--example", name)
      passes(build("one"))
      passes(build("several"))
      for (const wrong of ["list_for_one", "one_for_list"]) {
        const ran = build(wrong)
        expect(ran.code).not.toBe(0)
        expect(ran.text).toContain(`examples${process.platform === "win32" ? "\\" : "/"}${wrong}.rs`)
        expect(ran.text).toContain("error[E0308]: mismatched types")
      }
    },
    SLOW,
  )
})

/** Clippy on the looks of these contracts. Each stands alone in its module, without its component. */
function alone(name: string, contracts: Contract[]) {
  const looks = filesOf(contracts, new Map(contracts.map((one) => [one.name, page("first")]))).filter(
    ({ path }) => path.endsWith("/look.rs"),
  )
  expect(looks).toHaveLength(contracts.length)
  const modules = looks.map(({ path }) => path.split("/").at(-2)!)
  const place = trial(name, [], new Map(), {
    ...Object.fromEntries(looks.map(({ path, content }) => [path, content])),
    ...Object.fromEntries(
      modules.map((module) => [`rust/crates/egui/src/components/${module}.rs`, "pub(crate) mod look;\n"]),
    ),
    "rust/crates/egui/src/components.rs": modules.map((module) => `mod ${module};\n`).join(""),
  })
  return cargo(place, "clippy", "--package", "pickman-egui", "--lib")
}

describe("the contracts of design/components/", () => {
  const files = readdirSync(join(ROOT, "design", "components")).filter((file) => file.endsWith(".json"))

  testWithCargo(
    `each give a look that compiles by itself: ${files.join(", ")}`,
    () => {
      const contracts = files.map((file) => onEgui(contractIn(`design/components/${file}`)))
      passes(alone("design", contracts))
    },
    SLOW,
  )
})

describe("the names of Button", () => {
  test("have the form of Rust, and `href` and `type` exist on the web only", () => {
    const look = fileOf([button()], "button/look.rs")
    const enums = [...look.matchAll(/^pub enum (\w+)/gm)].map(([, name]) => name)
    expect(enums).toEqual(["ButtonVariant", "ButtonSize", "ButtonEvent"])
    expect(look).toMatch(
      /pub enum ButtonSize \{\s+Sm,\s+#\[default\]\s+Md,\s+Lg,\s+IconSm,\s+Icon,\s+IconLg,\s+\}/,
    )
    for (const name of ["control_padding_x", "control_ring_width", "label_underline", "CONTROL_SCALE_MOTION"])
      expect(look).toMatch(new RegExp(`\\b${name}\\b`))
    expect(look).not.toMatch(/href|ButtonType|Submit|Reset/)

    const mounts = fileOf([button()], "gallery/src/mounts.rs")
    const methods = [...mounts.matchAll(/component = component\.(\w+)\(/g)].map(([, name]) => name)
    expect(methods).toEqual(["accessible_name", "variant", "size", "icon", "icon_end", "loading", "disabled"])
    expect(mounts).not.toMatch(/href|"type"/)
  })

  test("reach the lists of both crates once", () => {
    const exported = fileOf([button()], "egui/src/components.rs")
    expect(exported).toContain("mod button;\npub use button::Button;\n")
    expect(exported).toContain(
      "pub use button::look::{ButtonAnswer, ButtonEvent, ButtonSize, ButtonVariant};",
    )
    expect(fileOf([button()], "egui/tests/it/components.rs")).toContain('#[path = "button.rs"]\nmod button;')
    expect(fileOf([button()], "gallery/src/components/mod.rs")).toContain(
      "pub mod button {\n    pub mod example;\n}",
    )
    expect(fileOf([button()], "gallery/tests/it/cases.rs")).toContain(
      '#[test]\nfn button() {\n    crate::run_cases("button");\n}',
    )
    expect(fileOf([button()], "gallery/src/mounts.rs")).toContain(
      'example: ("first", crate::components::button::example::example)',
    )
  })
})

describe("what stands on some platforms only", () => {
  test("a number and a movement with `only` are written for egui when it is named, and else not", () => {
    const look = fileOf([everyForm()], LOOK)
    expect(look).toContain("pub const OPENS_AFTER: Duration = Duration::from_millis(120);")
    expect(look).toContain("pub const FACE_HEIGHT_MOTION: Movement")
    expect(look).not.toMatch(/drag_?speed|900/i)

    const contract = everyForm()
    contract.numbers!["opensAfter"]!.only = ["web"]
    for (const motion of contract.motion!)
      if (motion.what.startsWith("face.")) motion.only = ["web", "flutter"]
    const without = fileOf([contract], LOOK)
    expect(without).not.toMatch(/OPENS_AFTER|FACE_HEIGHT_MOTION|FACE_OPACITY_MOTION/)
  })

  test("an event of an entry or a group with `only` is written for egui when it is named, and else not", () => {
    const later = (only: ("web" | "egui")[]) => {
      const toast = small("Toast", {
        options: {
          title: { type: "string", required: true },
          action: {
            type: "group",
            fields: {
              label: { type: "string", required: true },
              onPress: { type: "event" },
              onHold: { type: "event", only },
            },
          },
        },
      })
      return fileOf([toast], "toast/look.rs") + fileOf([toast], "gallery/src/mounts.rs")
    }
    expect(later(["egui"])).toContain("ActionHold,")
    expect(later(["web"])).toContain("ActionPress,")
    expect(later(["web"])).not.toMatch(/hold/i)
  })

  test("a value along the device takes `pointer`", () => {
    const look = fileOf([everyForm()], LOOK)
    expect(look).toContain("pub fn control_height() -> f32 {\n    Control::BASE.pointer_md\n}")
    expect(look).not.toContain("touch")
  })

  test("a name that Rust reserves is refused before a file is written", () => {
    const contract = everyForm()
    contract.options["impl"] = { type: "boolean" }
    expect(readContract(contract).refusals.map(({ reason }) => reason)).toContain(
      "impl is a reserved word in Rust",
    )
  })
})

describe("the movements", () => {
  test("two of one property also carry when they play", () => {
    const contract = everyForm()
    const first = contract.motion![0]!
    contract.motion!.push(
      { ...first, when: "it opens" },
      { ...first, when: "it opens", if: { multiple: true } },
    )
    const look = fileOf([contract], LOOK)
    const names = [...look.matchAll(/^pub const (CONTROL_SCALE\w*)/gm)].map(([, name]) => name)
    expect(names).toEqual([
      "CONTROL_SCALE_WHEN_PRESSED_OR_RELEASED_MOTION",
      "CONTROL_SCALE_WHEN_IT_OPENS_MOTION",
      "CONTROL_SCALE_WHEN_IT_OPENS_IF_MULTIPLE_IS_TRUE_MOTION",
    ])
  })
})

describe("the lists of the repository", () => {
  test("name only what is built, and stand there from the start", () => {
    const { contracts, galleries } = readDesign()
    const files = filesOf(contracts, galleries)
    for (const path of [
      "rust/crates/egui/src/components.rs",
      "rust/crates/egui/tests/it/components.rs",
      "rust/gallery/src/mounts.rs",
      "rust/gallery/src/components/mod.rs",
      "rust/gallery/tests/it/cases.rs",
    ]) {
      const file = files.find((one) => one.path === path)
      expect(file?.content, path).toStartWith("// Generated by bun run generate. Do not edit.\n")
      expect(file!.content.match(/^ *\/\/ end of /gm), path).toHaveLength(
        path.endsWith("mounts.rs") ? 52 : 26,
      )
    }
    expect(write({ root: ROOT, tokens: readTokens() })).toEqual(files)
  })
})

/** Every kind of component that a later contract brings, in the smallest form. */
const small = (name: string, rest: Partial<Contract>): Contract => ({
  name,
  use: "For the tests of the writer.",
  platforms: { web: "Not built yet.", flutter: "Not built yet.", egui: true },
  options: {},
  parts: { panel: { width: 100 } },
  access: { role: "group" },
  cases: [],
  ...rest,
})

describe("the forms of components that come later", () => {
  testWithCargo(
    "a look whose events all end with the same word compiles by itself",
    () => {
      const combobox = small("Combobox", {
        options: {
          value: { type: "entry", default: null, event: "onValueChange" },
          open: { type: "boolean", default: false, event: "onOpenChange" },
          query: { type: "string", default: "", event: "onQueryChange" },
        },
      })
      passes(alone("same-ending", [combobox]))
    },
    SLOW,
  )

  testWithCargo(
    "contents, `open`, contents in entries and a Toast mount as the ticket says",
    () => {
      const popover = small("Popover", {
        options: {
          open: { type: "boolean", default: false, event: "onOpenChange" },
          trigger: { type: "content", required: true },
          label: { type: "string", required: true },
          content: { type: "content", required: true },
        },
      })
      const dialog = small("Dialog", {
        options: {
          title: { type: "string", required: true },
          open: { type: "boolean", default: false, event: "onOpenChange" },
          content: { type: "content" },
          trigger: { type: "content" },
        },
      })
      const tabs = small("Tabs", {
        options: {
          label: { type: "string", required: true },
          items: {
            type: "list",
            required: true,
            entries: {
              item: {
                value: { type: "string", required: true },
                label: { type: "string", required: true },
                icon: { type: "icon" },
                content: { type: "content", required: true },
              },
            },
          },
          value: { type: "entry", default: null, event: "onValueChange" },
        },
      })
      const toast = small("Toast", {
        options: {
          title: { type: "string", required: true },
          action: {
            type: "group",
            fields: { label: { type: "string", required: true }, onPress: { type: "event" } },
          },
        },
      })
      const later = [popover, dialog, tabs, toast]
      const pages = later.map(({ name }) => `rust/gallery/src/components/${name.toLowerCase()}/example.rs`)
      const place = trial("later", later, new Map(later.map(({ name }) => [name, page("first")])), {
        ...Object.fromEntries(pages.map((path) => [path, EXAMPLE])),
        ...Object.fromEntries(
          later.map(({ name }) => {
            const file = `${name.toLowerCase()}.rs`
            return [
              `rust/crates/egui/src/components/${file}`,
              source(`tools/generate/look/egui/test/${file}`),
            ]
          }),
        ),
      })
      passes(cargo(place, "clippy", "--workspace", "--lib"))
      const mounts = filesOf(later, new Map(later.map(({ name }) => [name, page("first")]))).find(
        ({ path }) => path.endsWith("mounts.rs"),
      )!.content
      expect(mounts).toContain("Toaster::toast(ui.ctx(), component)")
      expect(mounts).toContain('name: "dialog",\n        mount: Some(')
      for (const name of ["popover", "tabs", "toast"])
        expect(mounts).toContain(`name: "${name}",\n        mount: None,`)

      // `cargo fmt --all` reads the list of modules too, so it has to find nothing to change there.
      const list = join(place, "rust", "crates", "egui", "src", "components.rs")
      const format = start(["rustfmt", "--check", "--config-path", join(ROOT, "rust", "rustfmt.toml"), list])
      passes(format)
    },
    SLOW,
  )

  test("a fixture stands in the lists when a scene of this platform names it", () => {
    const contract = everyForm()
    contract.fixtures!["other-menu"] = { about: "Only on the web.", uses: {} }
    contract.cases.push({ it: "is of the web", fixture: "other-menu", do: [], expect: {}, only: ["web"] })
    const mounts = fileOf([contract], "gallery/src/mounts.rs")
    expect(mounts).toContain('("menu", crate::components::toggle_group::menu::menu)')
    expect(mounts).not.toContain("other")
    contract.cases.at(-1)!.only = ["egui"]
    expect(fileOf([contract], "gallery/src/mounts.rs")).toContain(
      '("other-menu", crate::components::toggle_group::other_menu::other_menu)',
    )
  })
})
