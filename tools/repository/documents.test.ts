// What somebody reads who finds the repository on GitHub: whether it leads where it says, and is still true.

import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { readContracts } from "../contracts/read"

const ROOT = join(import.meta.dir, "..", "..")
const read = (path: string) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), "utf8") : "")

const DOCUMENTS = ["README.md", "SECURITY.md", "CONTRIBUTING.md"]
const FORMS = ".github/ISSUE_TEMPLATE"
const TEMPLATE = ".github/pull_request_template.md"

/** Where the links and the pictures of a text lead, without those to another site or to a heading of it. */
const files = (text: string) =>
  [...text.matchAll(/\]\(([^)\s]+)\)|\bsrc="([^"]+)"/g)]
    .map(([, link, src]) => link ?? src!)
    .filter((target) => !/^(https?:|#)/.test(target))
    .map((target) => target.split("#")[0]!)

describe("the documents of the repository", () => {
  test.each(DOCUMENTS)("%s leads only to files that are there", (document) => {
    expect(read(document)).not.toBe("")
    expect(files(read(document)).filter((file) => !existsSync(join(ROOT, file)))).toEqual([])
  })

  test("name only commands of package.json", () => {
    const { scripts } = JSON.parse(read("package.json"))
    const named = DOCUMENTS.flatMap((document) =>
      [...read(document).matchAll(/\bbun run ([\w-]+)/g)].map(([, script]) => script!),
    )
    expect(named).not.toEqual([])
    expect(named.filter((script) => !(script in scripts))).toEqual([])
  })

  test("name in README.md the versions that the manifests ask for", () => {
    const json = (path: string) => JSON.parse(read(path))
    const at = (path: string, version: RegExp) => version.exec(read(path))?.[1]
    for (const [tool, version] of [
      ["[Bun](https://bun.sh)", json("package.json").engines.bun.replace(">=", "")],
      ["Svelte", json("web/svelte/package.json").peerDependencies.svelte.replace("^", "")],
      ["Flutter", at("flutter/pickman/pubspec.yaml", /flutter: ">=(\d+\.\d+)\.0"/)],
      ["Rust", at("rust/Cargo.toml", /^rust-version = "(.+)"$/m)],
      ["egui", at("rust/Cargo.toml", /^egui = "(.+)"$/m)],
    ]) {
      expect(version).toMatch(/^\d/)
      expect(read("README.md")).toContain(`${tool} ${version} `)
    }
  })

  // Flutter and egui bring the fonts by themselves.
  test("name in README.md the stylesheet that brings the fonts to an application for the web", () => {
    const { exports } = JSON.parse(read("web/svelte/package.json"))
    expect(read("README.md")).toContain('`import "@pickman/svelte/fonts.css"`')
    expect(existsSync(join(ROOT, "web/svelte", exports["./fonts.css"]))).toBe(true)
  })

  test("name as not built yet, in README.md, the components of which that is so", () => {
    const missing = readContracts()
      .filter(({ platforms }) => Object.values(platforms).includes("Not built yet."))
      .map(({ name }) => name.replace(/\B(?=[A-Z])/g, "-").toLowerCase())
    const [, list = ""] = /^[^\n]*not built yet:\n\n((?:- .*\n)+)/im.exec(read("README.md")) ?? []
    const named = [...list.matchAll(/\(docs\/components\/([\w-]+)\.md\)/g)].map(([, page]) => page!)
    expect(named.toSorted()).toEqual(missing.toSorted())
  })
})

describe("SECURITY.md", () => {
  test("sends a report to the private form of GitHub and names no e-mail address", () => {
    const text = read("SECURITY.md")
    expect(text).toContain("https://github.com/alfin-efendy/pickman/security/advisories/new")
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.\w+/)
  })
})

// It is read below the address of a pull request, where a path of the repository leads nowhere.
test("the template of a pull request names whole addresses only", () => {
  expect(read(TEMPLATE)).toContain("https://github.com/alfin-efendy/pickman/blob/main/CONTRIBUTING.md")
  expect(files(read(TEMPLATE))).toEqual([])
})

describe("the forms for an issue", () => {
  type Field = { type?: string; id?: string; attributes?: { label?: string; value?: string } }
  type Form = { name?: string; description?: string; body?: Field[] }
  // config.yml beside them is no form: it says what the page above them shows.
  const forms = (existsSync(join(ROOT, FORMS)) ? readdirSync(join(ROOT, FORMS)) : [])
    .filter((file) => file !== "config.yml")
    .map((file) => [file, Bun.YAML.parse(read(`${FORMS}/${file}`)) as Form] as const)

  test("are at least one for a fault and one for a wish", () => {
    expect(forms.map(([file]) => file)).toEqual(expect.arrayContaining(["fault.yml", "wish.yml"]))
  })

  // GitHub leaves out a form that lacks one of these, and says so to nobody who opens an issue.
  test("have what GitHub asks of a form", () => {
    for (const [file, { name, description, body = [] }] of forms) {
      expect({ file, name, description }).toEqual({
        file,
        name: expect.any(String),
        description: expect.any(String),
      })
      const asked = body.filter(({ type }) => type !== "markdown")
      expect(asked).not.toEqual([])
      for (const { type, id, attributes } of asked) {
        expect(["input", "textarea", "dropdown", "checkboxes"]).toContain(type!)
        expect({ file, id, label: attributes?.label }).toEqual({
          file,
          id: expect.stringMatching(/^[\w-]+$/),
          label: expect.any(String),
        })
      }
      expect(new Set(asked.map(({ id }) => id)).size).toBe(asked.length)
    }
  })
})
