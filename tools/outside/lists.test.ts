import { describe, expect, test } from "bun:test"

import { compare, fromBun, fromCargo, fromPub } from "./lists"

describe("the list of an application, as each tool writes it", () => {
  test("bun pm ls --all, with what lies in a node_modules below another package", () => {
    const said = [
      String.raw`C:\Temp\pickman outside\web node_modules`,
      "├── @jridgewell/gen-mapping@0.3.13",
      "├── @pickman/svelte@git+ssh://git@github.com/alfin-efendy/pickman.git#d3dcd84",
      "│   ├── string-width@4.2.3",
      "│   │   └── emoji-regex@8.0.0",
      "│   └── svelte@5.62.0",
      "├── svelte@5.63.0",
      "└── vite@8.4.6",
      "    ├── esbuild@0.25.0",
      "    │   └── emoji-regex@8.0.0",
      "    └── @types/estree@1.0.11",
      "",
    ].join("\r\n")
    expect(fromBun(said)).toEqual([
      "@jridgewell/gen-mapping 0.3.13",
      "@pickman/svelte git+ssh://git@github.com/alfin-efendy/pickman.git#d3dcd84",
      "string-width 4.2.3",
      "emoji-regex 8.0.0",
      "svelte 5.62.0",
      "svelte 5.63.0",
      "vite 8.4.6",
      "esbuild 0.25.0",
      "@types/estree 1.0.11",
    ])
  })

  test("flutter pub deps --json, below a line of Flutter itself", () => {
    const packages = [
      { name: "outside", version: "1.0.0+1", kind: "root", source: "root" },
      { name: "pickman", version: "0.0.1-try", kind: "direct", source: "git" },
      { name: "lints", version: "6.1.0", kind: "transitive", source: "hosted" },
    ]
    const said = `Resolving dependencies...\n${JSON.stringify({ root: "outside", packages }, null, 2)}\n`
    expect(fromPub(said)).toEqual(["pickman 0.0.1-try", "lints 6.1.0"])
  })

  test("cargo tree --prefix none, without the application itself and with each crate once", () => {
    const said = [
      String.raw`outside v0.0.0 (C:\Temp\pickman outside\rust)`,
      "pickman-egui v0.0.1-try (https://github.com/alfin-efendy/pickman.git?tag=v0.0.1-try#ad13a628)",
      "egui v0.38.1",
      "serde_derive v1.0.230 (proc-macro)",
      "egui v0.38.1 (*)",
      "syn v2.0.117",
      "syn v3.0.3",
      "",
    ].join("\n")
    expect(fromCargo(said)).toEqual([
      "pickman-egui 0.0.1-try",
      "egui 0.38.1",
      "serde_derive 1.0.230",
      "syn 2.0.117",
      "syn 3.0.3",
    ])
  })
})

describe("what the kit adds to an application", () => {
  const without = ["svelte 5.63.0", "vite 8.4.6"]
  const kit = "@pickman/svelte 0.1.0"
  const wrong = (list: string[]) =>
    compare({ what: "an application", without, with: list, adds: [kit] }).wrong

  test("is right when it is what it may add", () => {
    expect(compare({ what: "an application", without, with: [kit, ...without], adds: [kit] })).toEqual({
      added: [kit],
      wrong: [],
    })
  })

  test("is wrong when it brings another package", () => {
    expect(wrong([kit, "clsx 2.1.1", ...without])).toEqual(["the kit also adds clsx 2.1.1"])
  })

  test("is wrong when it is not there, or in another version than the tag says", () => {
    expect(wrong(without)).toEqual([`the kit does not add ${kit}`])
    expect(wrong(["@pickman/svelte 0.0.9", ...without])).toEqual([
      "the kit also adds @pickman/svelte 0.0.9",
      `the kit does not add ${kit}`,
    ])
  })

  test("is wrong when it changes what the application had", () => {
    expect(wrong([kit, "svelte 5.46.4", "vite 8.4.6"])).toEqual([
      "the kit also adds svelte 5.46.4",
      "with the kit, svelte 5.63.0 is gone",
    ])
  })
})
