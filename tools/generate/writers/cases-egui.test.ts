import { describe, expect, test } from "bun:test"

import { testNeeding } from "../../check/needs"
import { SLOW } from "../../check/slow"
import type { Example, Gallery } from "../../contracts/types"
import { cargo, contractIn, EXAMPLE, everyForm, source, toggleGroup, trial } from "../look/egui/test/trial"
import { GENERATED_BY } from "../types"
import { pagesOf } from "./cases-egui"

const testWithCargo = testNeeding("cargo")

const PAGES = "rust/gallery/src/pages/components.rs"

/** The section of Toggle Group in the file that the writer gives for these examples. */
function section(examples: Example[]): string {
  const { content } = pagesOf([everyForm()], new Map([["ToggleGroup", { examples }]]))
  return /\n {4}\/\/ Toggle Group\n([^]*?)\n {4}\/\/ end of Toggle Group/.exec(content)![1]!
}

/** The options that the line of an example hands over. */
const optionsOf = (options: { [option: string]: unknown }) =>
  /None, (.*)\) \},$/m.exec(section([{ name: "first" }, { name: "second", with: options }]))?.[1]

describe("the pages of the egui gallery", () => {
  test("stand in one generated file with a section for each component, built or not", () => {
    const button = contractIn("design/components/button.json")
    button.platforms.egui = "Not built yet."
    const { path, content } = pagesOf([everyForm(), button], new Map())
    expect(path).toBe(PAGES)
    expect(content.split("\n")[0]).toBe(`// ${GENERATED_BY}`)
    expect(content.match(/\/\/ end of /g)).toHaveLength(26)
    expect(content).toContain("    // Button\n    // not built yet\n    // end of Button")
  })

  test("begin with the example that a person writes and mount the others, alone or in a fixture", () => {
    expect(
      section([
        { name: "two-of-three", moves: true },
        { name: "small", with: { size: "sm" } },
        { name: "in-a-menu", fixture: "menu", moves: true },
      ]).split("\n"),
    ).toEqual([
      "    Page {",
      '        name: "toggle-group",',
      "        examples: &[",
      '            Example { name: "two-of-three", moves: true, draw: crate::components::toggle_group::example::example },',
      '            Example { name: "small", moves: false, draw: |ui| mounted(ui, "toggle-group", "small", None, Options::default().with("size", "sm")) },',
      '            Example { name: "in-a-menu", moves: true, draw: |ui| mounted(ui, "toggle-group", "in-a-menu", Some("menu"), Options::default()) },',
      "        ],",
      "    },",
    ])
  })

  test("leave out an example of another platform, also in the first place", () => {
    const names = section([
      { name: "link", only: ["web"] },
      { name: "medium", only: ["egui", "flutter"] },
      { name: "touch", only: ["flutter"] },
    ]).match(/name: "[^"]+", moves/g)
    expect(names).toEqual(['name: "medium", moves'])
    expect(section([{ name: "link", only: ["web"] }, { name: "medium" }])).toContain(
      "draw: crate::components::toggle_group::example::example",
    )
  })

  test("write each kind of value as the options take it", () => {
    expect(optionsOf({ label: 'Say "hi"\\' })).toBe('Options::default().with("label", "Say \\"hi\\"\\\\")')
    expect(optionsOf({ loading: true, columns: 3, share: 0.5 })).toBe(
      'Options::default().with("loading", true).with("columns", Value::Number(3.0)).with("share", Value::Number(0.5))',
    )
    expect(optionsOf({ value: null })).toBe('Options::default().with("value", Value::Null)')
    expect(optionsOf({ items: [{ value: "a" }, "b"] })).toBe(
      'Options::default().with("items", Value::List(vec![Options::default().with("value", "a").into(), "b".into()]))',
    )
  })

  testWithCargo(
    "compile without a warning, with every kind of value and without any component",
    () => {
      const items = [
        { value: "small", label: "Small", disabled: true },
        { value: "large", label: "Large" },
      ]
      const gallery: Gallery = {
        examples: [
          { name: "first" },
          { name: "second", with: { label: "Size", items, value: null, multiple: true } },
          { name: "in-a-menu", with: { label: "Size", items, value: ["small"] }, fixture: "menu" },
        ],
      }
      const group = "rust/crates/egui/src/components/toggle_group.rs"
      const folder = "rust/gallery/src/components/toggle_group"
      const galleries = new Map([["ToggleGroup", gallery]])
      const shared = {
        "rust/gallery/src/lib.rs":
          "pub mod components;\npub mod mounted;\npub mod mounts;\npub mod options;\npub mod pages;\n",
        "rust/gallery/src/mounted.rs": source("rust/gallery/src/mounted.rs"),
        "rust/gallery/src/pages.rs": [
          "pub mod components;",
          "pub struct Page {",
          "    pub name: &'static str,",
          "    pub examples: &'static [Example],",
          "}",
          "pub struct Example {",
          "    pub name: &'static str,",
          "    pub moves: bool,",
          "    pub draw: fn(&mut eframe::egui::Ui),",
          "}",
          "",
        ].join("\n"),
      }
      const built = trial("pages", [everyForm()], galleries, {
        ...shared,
        [group]: toggleGroup(),
        [`${folder}/example.rs`]: EXAMPLE,
        [`${folder}/menu.rs`]: source("tools/generate/look/egui/test/toggle_group_menu.rs"),
        [PAGES]: pagesOf([everyForm()], galleries).content,
      })
      const none = trial("pages-of-nothing", [], new Map(), {
        ...shared,
        [PAGES]: pagesOf([], new Map()).content,
      })
      for (const place of [built, none]) {
        const ran = cargo(place, "clippy", "--package", "pickman-gallery", "--lib")
        expect({ code: ran.code, text: ran.code === 0 ? "" : ran.text }).toEqual({ code: 0, text: "" })
      }
    },
    SLOW,
  )
})
