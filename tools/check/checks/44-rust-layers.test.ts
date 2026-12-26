import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { ROOT, pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const testWithCargo = testNeeding("cargo")

const manifest = (crate: string) => `rust/${crate}/Cargo.toml`

/** The workspace with its real manifests, empty crates and the files a test writes, below rust/. */
const kit = (files: Record<string, string> = {}) =>
  sandbox({
    checks: ["44-rust-layers.ts"],
    files: [
      "rust/Cargo.toml",
      ...["crates/tokens", "crates/behavior", "crates/egui", "gallery"].map(manifest),
    ],
    write: {
      "rust/crates/tokens/src/lib.rs": "",
      "rust/crates/behavior/src/lib.rs": "",
      "rust/crates/egui/src/lib.rs": "",
      "rust/gallery/src/main.rs": "fn main() {}\n",
      ...Object.fromEntries(Object.entries(files).map(([path, text]) => [`rust/${path}`, text])),
    },
    git: true,
  })

/** The files of pickman-egui, by their path in its src/. */
const egui = (files: Record<string, string>) =>
  kit(Object.fromEntries(Object.entries(files).map(([path, text]) => [`crates/egui/src/${path}`, text])))

/** The manifest of a crate with one more line in a table, which is made when it is missing. */
const adding = (crate: string, line: string, table = "[dependencies]") => {
  const text = readFileSync(join(ROOT, manifest(crate)), "utf8")
  const whole = text.includes(`${table}\n`)
    ? text.replace(`${table}\n`, `${table}\n${line}\n`)
    : `${text}\n${table}\n${line}\n`
  return { [`${crate}/Cargo.toml`]: whole }
}

const passes = (place: string) => {
  const ran = runCheck(place, "rust")
  expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
}

/** Fails with these failures and no other. */
const failsWith = (place: string, ...lines: string[]) => {
  const ran = runCheck(place, "rust")
  expect(ran.code).toBe(1)
  for (const line of lines) expect(ran.text).toContain(line)
  expect(ran.text).toContain(`${lines.length} failure${lines.length === 1 ? "" : "s"} in`)
}

describe("the layers of the Rust crates", () => {
  testWithCargo(
    "pickman-tokens that depends on pickman-behavior fails the check, with the file and the crate",
    () => {
      failsWith(
        kit(adding("crates/tokens", "pickman-behavior.workspace = true")),
        "rust/crates/tokens/Cargo.toml: pickman-tokens depends on `pickman-behavior`: values must not depend on behaviour",
      )
    },
    SLOW,
  )

  testWithCargo(
    "pickman-behavior that depends on pickman-egui fails the check, also for one system only",
    () => {
      failsWith(
        kit(
          adding("crates/behavior", "pickman-egui.workspace = true", "[target.'cfg(windows)'.dependencies]"),
        ),
        "rust/crates/behavior/Cargo.toml: pickman-behavior depends on `pickman-egui`: behaviour must not depend on a component",
      )
    },
    SLOW,
  )

  testWithCargo(
    "a development dependency passes: a test may import from every layer",
    () => {
      passes(kit(adding("crates/tokens", "pickman-behavior.workspace = true", "[dev-dependencies]")))
    },
    SLOW,
  )

  test(
    "a PATH without cargo fails the check and names it",
    () => {
      const ran = runCheckWith(kit(), pathWithout("cargo"), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("cargo is not on the PATH")
    },
    SLOW,
  )
})

describe("circles of egui components", () => {
  testWithCargo(
    "a circle of three components fails the check and is named, once",
    () => {
      failsWith(
        egui({
          "lib.rs": "pub mod components;\npub mod shared;\n",
          "components.rs": "pub mod button;\npub mod tooltip;\n",
          "components/button.rs": "use super::tooltip::Tooltip;\n",
          "components/tooltip/mod.rs": "use crate::{components as _, shared::cut_text::cut_text};\n",
          "shared.rs": "pub mod cut_text;\n",
          "shared/cut_text.rs": "pub fn cut_text() {\n    crate::components::button::Button::new();\n}\n",
        }),
        "a circle of components: button → tooltip → shared/cut-text → button",
      )
    },
    SLOW,
  )

  testWithCargo(
    "a circle is found behind the names that a list hands on",
    () => {
      failsWith(
        egui({
          "lib.rs": "pub mod components;\npub mod shared;\npub use components::*;\n",
          "components.rs": "mod button;\nmod tooltip;\npub use button::Button;\npub use tooltip::*;\n",
          "components/button.rs": "use crate::shared::cut_text as cut;\npub struct Button;\n",
          "components/tooltip.rs": "use crate::Button;\npub struct Tooltip;\n",
          "shared.rs": [
            "mod cut_text {",
            "    use crate::components::Tooltip;",
            "    pub fn cut_text() {}",
            "}",
            "pub use cut_text::cut_text;",
            "",
          ].join("\n"),
        }),
        "a circle of components: button → shared/cut-text → tooltip → button",
      )
    },
    SLOW,
  )

  testWithCargo(
    "the chain button, shared/cut-text, tooltip and shared/panel-stack passes, behind lists as well",
    () => {
      passes(
        egui({
          "lib.rs":
            "pub mod components;\npub mod shared;\npub use components::{button::Button, tooltip::Tooltip};\n",
          "components.rs": "pub mod button;\npub mod tooltip;\n",
          "components/button.rs": "use crate::shared::cut_text;\npub struct Button;\n",
          "components/tooltip.rs": "use crate::shared::panel_stack;\npub struct Tooltip;\n",
          "shared.rs":
            "mod cut_text;\nmod panel_stack;\npub use cut_text::cut_text;\npub use panel_stack::panel_stack;\n",
          "shared/cut_text.rs": "use crate::Tooltip;\npub fn cut_text() {}\n",
          "shared/panel_stack.rs": "pub fn panel_stack() {}\n",
        }),
      )
    },
    SLOW,
  )

  // Only the item itself is there for tests alone: what stands behind it is read again.
  for (const item of [
    "use std::fmt::Debug;",
    "pub(crate) use std::{fmt::Debug, rc::Rc};",
    "mod tests;",
    "const STEPS: [u8; 2] = [1, 2];",
    "static STEP: u8 = 1;",
    "type Step = u8;",
    "extern crate std;",
    "struct Step(u8);",
    "fn step() { let _ = [1; 2]; }",
    "mod tests { use super::*; }",
  ]) {
    testWithCargo(
      `a circle behind #[cfg(test)] ${item} fails the check`,
      () => {
        failsWith(
          egui({
            "lib.rs": "pub mod components;\n",
            "components.rs": "pub mod button;\npub mod tooltip;\n",
            "components/button.rs": `#[cfg(test)]\n${item}\nuse super::tooltip::Tooltip;\n`,
            "components/tooltip.rs": "use super::button::Button;\n",
          }),
          "a circle of components: button → tooltip → button",
        )
      },
      SLOW,
    )
  }

  // A field, a variant, a parameter and an arm end at their comma, not at the bracket around them.
  for (const code of [
    "struct Button { #[cfg(test)] probe: u8, tip: super::tooltip::Tooltip }",
    "struct Button { #[cfg(test)] probe: Vec<Option<u8>>, tip: super::tooltip::Tooltip }",
    "struct Button(#[cfg(test)] pub u8, super::tooltip::Tooltip);",
    "enum Button { #[cfg(test)] Probe, Tip(super::tooltip::Tooltip) }",
    "fn button(#[cfg(test)] probe: u8, tip: super::tooltip::Tooltip) {}",
    "fn button() { Self { #[cfg(test)] probe: 1 < 2, tip: super::tooltip::Tooltip::new() }; }",
    "fn button() { match 1 { #[cfg(test)] 0 => 1, _ => super::tooltip::Tooltip::new() }; }",
    "fn button() { match 1 { #[cfg(test)] a if a < 1 => 1, b if b > 1 => super::tooltip::Tooltip::new() }; }",
  ]) {
    testWithCargo(
      `a circle behind the comma fails the check: ${code}`,
      () => {
        failsWith(
          egui({
            "lib.rs": "pub mod components;\n",
            "components.rs": "pub mod button;\npub mod tooltip;\n",
            "components/button.rs": `${code}\n`,
            "components/tooltip.rs": "use super::button::Button;\n",
          }),
          "a circle of components: button → tooltip → button",
        )
      },
      SLOW,
    )
  }

  testWithCargo(
    "what only a test, a comment or a text imports closes no circle",
    () => {
      passes(
        egui({
          "lib.rs": "pub mod components;\n",
          "components.rs": "pub mod button;\npub mod tooltip;\n",
          "components/button.rs": "use super::tooltip::Tooltip;\npub struct Button;\n",
          "components/tooltip.rs": [
            "// use super::button::Button;",
            "/* /* */ use super::button::Button; */",
            'const TEXT: &str = r#"use " super::button::Button;"#;',
            "pub struct Tooltip<'a>(&'a str);",
            "#[cfg(test)]",
            "mod tests {",
            "    use super::super::button::Button;",
            "}",
            "#[cfg(test)]",
            "mod more;",
            "#[cfg(test)]",
            "pub(crate) use super::button::{self, Button};",
            "struct Trial {",
            "    #[cfg(test)]",
            "    field: super::button::Button,",
            "    #[cfg(test)]",
            "    pair: Map<Box<dyn Fn() -> u8>, super::button::Button>,",
            "}",
            "#[cfg(test)]",
            "fn trial<A, B>() where A: Clone, B: Into<super::button::Button> {",
            "    super::button::Button::new();",
            "}",
            "#[cfg(test)]",
            "const DRAW: fn(u8, u8) = |a, b| super::button::Button::draw(a, b);",
            "",
          ].join("\n"),
          "components/tooltip/more.rs": "use crate::components::button::Button;\n",
        }),
      )
    },
    SLOW,
  )
})

describe("what the Rust crates pull into an application", () => {
  for (const [crate, name] of [
    ["crates/tokens", "pickman-tokens"],
    ["crates/behavior", "pickman-behavior"],
    ["crates/egui", "pickman-egui"],
  ] as const) {
    testWithCargo(
      `a dependency of ${name} fails the check, with the crate and the dependency`,
      () => {
        failsWith(
          kit(adding(crate, "serde_json.workspace = true")),
          `rust/${crate}/Cargo.toml: ${name} depends on \`serde_json\``,
        )
      },
      SLOW,
    )
  }

  testWithCargo(
    "another egui than 0.38 fails the check",
    () => {
      const real = readFileSync(join(ROOT, "rust/Cargo.toml"), "utf8")
      failsWith(
        kit({ "Cargo.toml": real.replace('egui = "0.38"', 'egui = "0.37"') }),
        "rust/crates/egui/Cargo.toml: pickman-egui depends on `egui` ^0.37",
      )
    },
    SLOW,
  )

  testWithCargo("the crates of today and the gallery with its tools pass", () => passes(kit()), SLOW)
})
