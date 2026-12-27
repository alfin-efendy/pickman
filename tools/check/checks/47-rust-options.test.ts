// `bun run check rust` on a component that forgets an option of its contract. A method is missed by
// the compiler, in the mounts of the gallery; what `new` takes is compared by the check beside this.

import { afterEach, describe, expect, test } from "bun:test"
import { join } from "node:path"

import { contractIn, EXAMPLE, everyForm, page, source, workspace } from "../../generate/look/egui/test/trial"
import { filesOf } from "../../generate/writers/look-egui"
import { testNeeding } from "../needs"
import { ROOT, removeSandboxes, runCheckWith, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import type { Contract } from "../../contracts/types"
import { missingIn } from "./47-rust-options"

afterEach(removeSandboxes)

const testWithCargo = testNeeding("cargo")

const button = (): Contract => {
  const contract = contractIn("design/components/button.json")
  return { ...contract, platforms: { ...contract.platforms, egui: true } }
}

const whole = source("tools/generate/look/egui/test/button.rs")

/** The same component without one of its methods. */
const without = (method: string): string => {
  const left = whole.replace(new RegExp(`\\n    pub fn ${method}\\(mut self[\\s\\S]*?\\n    \\}\\n`), "")
  if (left === whole) throw new Error(`the Button of the tests has no ${method}`)
  return left
}

/** A panel with a main content, which goes to the closure of `show`, and another, which has a method. */
const dialog = (): Contract => ({
  name: "Dialog",
  use: "For the tests of the check.",
  platforms: { web: "Not built yet.", flutter: "Not built yet.", egui: true },
  options: {
    title: { type: "string", required: true },
    open: { type: "boolean", default: false, event: "onOpenChange" },
    content: { type: "content" },
    trigger: { type: "content" },
  },
  parts: { panel: { width: 100 } },
  access: { role: "group" },
  cases: [{ it: "is there", do: [], expect: { moving: false } }],
})

/** `bun run check rust` where one component is built in egui with this code, with the compiler and the check. */
function checked(name: string, code: string, contract = button()) {
  const written = filesOf([contract], new Map([[contract.name, page("primary")]]))
  const component = contract.name.toLowerCase()
  const crates = ["tokens", "behavior", "egui"].map((crate) => `rust/crates/${crate}`)
  const place = sandbox({
    checks: ["42-rust-clippy.ts", "47-rust-options.ts"],
    folders: ["design", ...crates.map((crate) => `${crate}/src`), "rust/crates/tokens/fonts"],
    // The reader of the contracts measures colours with the accent rule of the web.
    files: [...crates.map((crate) => `${crate}/Cargo.toml`), "web/svelte/src/behavior/accent.ts"],
    write: {
      ...workspace(name),
      ...Object.fromEntries(written.map(({ path, content }) => [path, content])),
      [`design/components/${component}.json`]: JSON.stringify(contract),
      [`rust/crates/egui/src/components/${component}.rs`]: code,
      [`rust/crates/egui/tests/it/${component}.rs`]: "",
      [`rust/gallery/src/components/${component}/example.rs`]: EXAMPLE,
    },
    git: true,
  })
  return runCheckWith(
    place,
    { ...(process.env as Record<string, string>), CARGO_TARGET_DIR: join(ROOT, "rust", "target") },
    "rust",
  )
}

describe("the check of the options in egui", () => {
  testWithCargo(
    "passes a component that takes every option of its contract",
    () => {
      const ran = checked("whole", whole)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  testWithCargo(
    "fails and names an option that has no method",
    () => {
      // The field is still filled and read, so nothing but the missing method can fail.
      const ran = checked("no-loading", without("loading"))
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/rust\/gallery\/src\/mounts\.rs:\d+:\d+: .*no method named `loading`/)
    },
    SLOW,
  )

  testWithCargo(
    "fails and names a required option that `new` does not take",
    () => {
      const ran = checked(
        "no-label",
        whole.replace("new(label: impl Into<String>)", "new()").replace("label.into()", "String::new()"),
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(
        "rust/crates/egui/src/components/button.rs:21: Button::new does not take `label`, which its contract requires",
      )
    },
    SLOW,
  )

  testWithCargo(
    "fails and names a main content that `show` does not take",
    () => {
      const taken = ", content: impl FnOnce(&mut egui::Ui)"
      const code = source("tools/generate/look/egui/test/dialog.rs")
      expect(code).toContain(taken)
      const ran = checked(
        "no-content",
        code.replace(taken, "").replace("content(ui);", "ui.separator();"),
        dialog(),
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(
        "rust/crates/egui/src/components/dialog.rs:34: Dialog::show does not take `content`, the main content of its contract, as a closure behind `ui`",
      )
    },
    SLOW,
  )
})

describe("what `show` takes", () => {
  const reasons = (show: string, contract = dialog()) =>
    missingIn(contract, `impl<'a> Dialog<'a> { pub fn new(title: String) -> Self { Self } ${show} }`).map(
      ({ reason }) => reason,
    )
  const missing =
    "Dialog::show does not take `content`, the main content of its contract, as a closure behind `ui`"

  test("is the main content behind `ui`, under any name and with any type of closure", () => {
    for (const whole of [
      "pub fn show(self, ui: &mut egui::Ui, content: impl FnOnce(&mut egui::Ui)) {}",
      "pub fn show(mut self, ui: &mut Ui, add_contents: impl FnOnce(&mut Ui) -> bool) {}",
      "pub fn show<R>(self, ui: &mut Ui, content: impl FnOnce(&mut Ui) -> R) -> R {}",
      "pub fn show<F: FnOnce(&mut Ui) -> bool>(self, ui: &mut Ui, content: F) {}",
      "pub fn show<F>(self, ui: &mut Ui, content: F) where F: FnOnce(&mut Ui) {}",
    ])
      expect(reasons(whole), whole).toEqual([])
    for (const without of [
      "pub fn show(self, ui: &mut egui::Ui) {}",
      "pub fn show<F: FnOnce(&mut Ui, bool)>(self, ui: &mut Ui) {}",
    ])
      expect(reasons(without), without).toEqual([missing])
    expect(reasons("")).toEqual(["Dialog has no function `show`"])
  })

  test("is nothing more for a component without a main content", () => {
    const contract = dialog()
    delete contract.options["content"]
    expect(reasons("pub fn show(self, ui: &mut egui::Ui) {}", contract)).toEqual([])
  })
})

describe("what `new` takes", () => {
  const items = "items: Vec<ToggleGroupEntry<'a>>"
  const code = (one: string, several: string) => `
    // impl ToggleGroup { pub fn new(wrong: bool) {} }
    impl Default for ToggleGroup<'_> { fn default() -> Self { Self::new(vec![], &mut None) } }
    impl Other { pub fn new(wrong: bool) -> Self { Self } }
    impl<'a> ToggleGroup<'a> {
        pub fn new(${one}) -> Self { Self::of("}") }
        pub fn multiple(${several}) -> Self { Self::of('{') }
    }`
  const reasons = (one: string, several: string) =>
    missingIn(everyForm(), code(one, several)).map(({ reason }) => reason)

  test("is every required option in the order of the contract, and the value last, in both forms", () => {
    expect(
      reasons(`${items}, value: &'a mut Option<String>`, `${items}, value: &'a mut Vec<String>`),
    ).toEqual([])
    expect(reasons(`${items}, value: &'a mut Option<String>,`, items)).toEqual([
      "ToggleGroup::multiple does not take `value`, which its contract requires",
    ])
    expect(
      reasons(`value: &'a mut Option<String>, ${items}`, `${items}, value: &'a mut Vec<String>`),
    ).toEqual(["ToggleGroup::new takes (value, items), and its contract gives the order (items, value)"])
    expect(
      reasons(`${items}, draw: impl Fn(u8, u8) -> bool, value: &'a mut Option<String>`, `${items}, value: X`),
    ).toEqual(["ToggleGroup::new takes `draw`, which is no required option of its contract"])
  })

  test("stands in the file of the component", () => {
    expect(missingIn(everyForm(), "pub struct ToggleGroup;").map(({ reason }) => reason)).toEqual([
      "ToggleGroup has no function `new`",
      "ToggleGroup has no function `multiple`",
    ])
  })
})
