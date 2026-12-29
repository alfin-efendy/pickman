// A kit that asks for a package which the application has already adds nothing to its list. So the command
// also looks at what the kit brings to a package that has nothing.

import { afterAll, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { testNeeding } from "../check/needs"
import { SLOW } from "../check/slow"
import { alone as flutterAlone } from "./flutter"
import { write } from "./job"
import { compare } from "./lists"
import { alone as svelteAlone } from "./web"

const ROOT = join(import.meta.dir, "..", "..")
const place = mkdtempSync(join(tmpdir(), "pickman outside alone "))
afterAll(() => rmSync(place, { recursive: true, force: true }), SLOW)

/** A Svelte kit that asks for this, and what the command finds wrong with it. */
function svelteKit(name: string, asks: object): string[] {
  const kit = join(place, name, "kit")
  write(kit, "package.json", JSON.stringify({ name: "@pickman/svelte", version: "0.0.0", ...asks }))
  const source = { root: ROOT, version: "0.0.0", svelte: `file:${kit}` }
  return compare(svelteAlone(source, join(place, name, "web"))).wrong
}

test(
  "Svelte: the kit may ask for svelte, and for nothing else that an application has",
  () => {
    // They stand in for what each application has: one of its tools, and something that Svelte itself needs.
    for (const name of ["vite", "magic-string"])
      write(place, `${name}/package.json`, JSON.stringify({ name, version: "1.0.0" }))
    const at = (name: string) => `file:${join(place, name)}`

    const svelte = "^5.0.0"
    expect(svelteKit("right", { peerDependencies: { svelte } })).toEqual([])
    const wrong = svelteKit("wrong", {
      dependencies: { "magic-string": at("magic-string") },
      peerDependencies: { svelte, vite: at("vite") },
    })
    expect(wrong).toHaveLength(2)
    expect(wrong[0]).toStartWith("the kit also adds magic-string ")
    expect(wrong[1]).toStartWith("the kit also adds vite ")
  },
  SLOW,
)

/** The same for a Flutter kit. */
function flutterKit(name: string, asks: object): string[] {
  const root = join(place, name)
  const pubspec = (more: object) =>
    JSON.stringify({ version: "0.0.0", publish_to: "none", environment: { sdk: "^3.0.0" }, ...more })
  const dependencies = { flutter: { sdk: "flutter" }, ...asks }
  write(root, "flutter/pickman/pubspec.yaml", pubspec({ name: "pickman", dependencies }))
  write(root, "material_ui/pubspec.yaml", pubspec({ name: "material_ui" }))
  const source = { root, version: "0.0.0", svelte: "" }
  return compare(flutterAlone(source, join(root, "outside"))).wrong
}

testNeeding("flutter")(
  "Flutter: the kit may ask for the Flutter SDK, and not for Material, which an application has",
  () => {
    expect(flutterKit("right", {})).toEqual([])
    expect(flutterKit("wrong", { material_ui: { path: "../../material_ui" } })).toEqual([
      "the kit also adds material_ui 0.0.0",
    ])
  },
  SLOW,
)
