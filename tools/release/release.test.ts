import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { testNeeding } from "../check/needs"
import { ROOT, runIn } from "../check/sandbox"
import type { Ran } from "../check/sandbox"
import { SLOW } from "../check/slow"
import {
  NEXT as VERSION,
  PRESENT,
  clone,
  forgetInBun,
  git,
  gitThatRefuses,
  pushed,
  release,
  removeClones,
  temporary,
  write,
} from "./test/clone"

afterAll(removeClones, SLOW)

const MANIFESTS = ["package.json", "web/svelte/package.json", "web/gallery/package.json"]
const PUBSPECS = ["flutter/pickman/pubspec.yaml", "flutter/gallery/pubspec.yaml"]
const CRATES = ["pickman-behavior", "pickman-egui", "pickman-gallery", "pickman-tokens"]

const lastLine = (text: string) => text.trimEnd().split("\n").at(-1)

type Package = { name: string; version: string }
const versions = (packages: Package[]) =>
  Object.fromEntries(packages.map(({ name, version }) => [name, version]))

// One release that every test of this group looks at, made with a git that refuses to push.
describe("bun run release on a clean main with a green check", () => {
  const strict = gitThatRefuses(["push"])
  let place = ""
  let before = ""
  let atOrigin: string[] = []
  let ran: Ran

  beforeAll(() => {
    place = clone()
    before = git(place, "rev-parse", "HEAD")
    atOrigin = pushed(place)
    ran = release(place, [VERSION], strict.env)
  }, SLOW)

  const json = (path: string) => JSON.parse(readFileSync(join(place, path), "utf8"))
  const text = (path: string) => readFileSync(join(place, path), "utf8")

  test("runs the check and ends with 0", () => {
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.out).toContain("the stub of the check ran")
  })

  test("writes the version into every package", () => {
    const carried: Record<string, string> = {
      ...Object.fromEntries(MANIFESTS.map((path) => [path, json(path).version])),
      ...Object.fromEntries(PUBSPECS.map((path) => [path, (Bun.YAML.parse(text(path)) as Package).version])),
      "rust/Cargo.toml": (Bun.TOML.parse(text("rust/Cargo.toml")) as { workspace: { package: Package } })
        .workspace.package.version,
    }
    expect(carried).toEqual({
      "package.json": VERSION,
      "web/svelte/package.json": VERSION,
      "web/gallery/package.json": VERSION,
      "flutter/pickman/pubspec.yaml": VERSION,
      "flutter/gallery/pubspec.yaml": VERSION,
      "rust/Cargo.toml": VERSION,
    })
  })

  test("lets a crate ask for that version of the other crates", () => {
    const { dependencies } = (
      Bun.TOML.parse(text("rust/Cargo.toml")) as {
        workspace: { dependencies: Record<string, { version: string } | string> }
      }
    ).workspace
    expect(dependencies).toMatchObject({
      "pickman-tokens": { version: VERSION },
      "pickman-behavior": { version: VERSION },
      "pickman-egui": { version: VERSION },
    })
  })

  test("writes the version into the lock files", () => {
    const bun = Bun.JSONC.parse(text("bun.lock")) as { workspaces: Record<string, Package> }
    const cargo = Bun.TOML.parse(text("rust/Cargo.lock")) as { package: Package[] }
    const dart = Bun.YAML.parse(text("flutter/gallery/pubspec.lock")) as {
      packages: Record<string, Package>
    }
    expect({
      svelte: bun.workspaces["web/svelte"]?.version,
      gallery: bun.workspaces["web/gallery"]?.version,
      ...versions(cargo.package.filter(({ name }) => name.startsWith("pickman"))),
      pickman: dart.packages["pickman"]?.version,
    }).toEqual({
      svelte: VERSION,
      gallery: VERSION,
      ...Object.fromEntries(CRATES.map((name) => [name, VERSION])),
      pickman: VERSION,
    })
  })

  testNeeding("cargo")(
    "leaves a Cargo.lock that Cargo takes as it stands",
    () => {
      const read = runIn(join(place, "rust"), ["cargo", "metadata", "--locked", "--format-version", "1"])
      expect({ code: read.code, err: read.err }).toMatchObject({ code: 0 })
      const { packages } = JSON.parse(read.out) as { packages: Package[] }
      expect(versions(packages.filter(({ name }) => name.startsWith("pickman")))).toEqual(
        Object.fromEntries(CRATES.map((name) => [name, VERSION])),
      )
    },
    SLOW,
  )

  test("makes one commit on main, which holds nothing but the versions", () => {
    expect(git(place, "rev-list", "--parents", "main", `^${before}`)).toBe(
      `${git(place, "rev-parse", "main")} ${before}`,
    )
    expect(git(place, "symbolic-ref", "HEAD")).toBe("refs/heads/main")
    expect(git(place, "status", "--porcelain")).toBe("")
    const changed = git(place, "show", "--format=", "--unified=0", "main").split("\n")
    const lines = changed.filter((line) => /^[+-](?![+-])/.test(line))
    expect(lines.filter((line) => !line.includes(line.startsWith("+") ? VERSION : PRESENT))).toEqual([])
    expect(lines.length).toBeGreaterThan(0)
  })

  test("puts one tag on that commit, and one on the built Svelte package alone", () => {
    expect(git(place, "tag").split("\n")).toEqual([`svelte-v${VERSION}`, `v${VERSION}`])
    expect(git(place, "rev-parse", `v${VERSION}`)).toBe(git(place, "rev-parse", "main"))
    expect(git(place, "ls-tree", "--name-only", `svelte-v${VERSION}`).split("\n")).toEqual([
      "LICENSE",
      "THIRD_PARTY_NOTICES.md",
      "dist",
      "docs",
      "package.json",
    ])
    // No history behind it: an application that takes the tag gets nothing of the repository.
    expect(git(place, "rev-list", `svelte-v${VERSION}`)).toBe(git(place, "rev-parse", `svelte-v${VERSION}`))
  })

  test(
    "packs the documentation pages of the kit with the built Svelte package",
    () => {
      const pages = git(place, "ls-tree", "-r", "--name-only", `svelte-v${VERSION}`, "docs/").split("\n")
      expect(pages).toContain("docs/spinner.md")
      expect(git(place, "show", `svelte-v${VERSION}:docs/spinner.md`)).toBe(
        git(place, "show", "main:docs/components/spinner.md"),
      )
      const { files } = JSON.parse(git(place, "show", `svelte-v${VERSION}:package.json`)) as {
        files: string[]
      }
      expect(files).toContain("docs")
    },
    SLOW,
  )

  test("packs the licence of each font beside it in the built Svelte package", () => {
    const files = git(place, "ls-tree", "-r", "--name-only", `svelte-v${VERSION}`).split("\n")
    const fonts = files.filter((path) => path.includes("/fonts/")).map((path) => path.split("/fonts/")[1])
    expect(fonts).toEqual(
      expect.arrayContaining([
        "Inter-LICENSE.txt",
        "Inter.woff2",
        "JetBrainsMono-OFL.txt",
        "JetBrainsMono.woff2",
      ]),
    )
  })

  test("leaves the tests out of the built Svelte package", () => {
    const files = git(place, "ls-tree", "-r", "--name-only", `svelte-v${VERSION}`).split("\n")
    expect(files).toContain("dist/src/theme/moving.js")
    expect(files.filter((path) => /test/.test(path))).toEqual([])
  })

  test("points the exports of the built Svelte package at built files, and those of the repository at the sources", () => {
    const targets = (exports: Record<string, unknown>): string[] =>
      Object.values(exports).flatMap((to) =>
        typeof to === "string" ? [to] : to === null ? [] : targets(to as Record<string, unknown>),
      )
    const inTag = JSON.parse(git(place, "show", `svelte-v${VERSION}:package.json`))
    expect(inTag).toMatchObject({ name: "@pickman/svelte", version: VERSION })
    const built = targets(inTag.exports).filter((to) => to !== "./package.json")
    const sources = targets(json("web/svelte/package.json").exports).filter((to) => to !== "./package.json")
    expect(built.filter((to) => !to.startsWith("./dist/"))).toEqual([])
    expect(sources.filter((to) => !to.startsWith("./src/"))).toEqual([])
    expect(built).toHaveLength(sources.length)
    // What the repository blocks stays blocked.
    for (const folder of ["./tokens/*", "./behavior/*", "./shared/*"])
      expect(inTag.exports[folder]).toBeNull()
  })

  test("ends its output with the line that pushes the commit and both tags", () => {
    const line = lastLine(ran.out) ?? ""
    expect(line).toStartWith("git push ")
    // The line itself, asked only what it would do.
    const would = git(place, ...line.split(" ").slice(1), "--dry-run", "--porcelain")
    expect(would.match(/refs\/\S+(?=\t)/g)?.sort()).toEqual([
      "refs/heads/main:refs/heads/main",
      `refs/tags/svelte-v${VERSION}:refs/tags/svelte-v${VERSION}`,
      `refs/tags/v${VERSION}:refs/tags/v${VERSION}`,
    ])
  })

  test("never calls git push, and leaves the origin as it was", () => {
    expect(strict.asked().length).toBeGreaterThan(0)
    expect(strict.asked().filter((call) => call.includes("push"))).toEqual([])
    expect(pushed(place)).toEqual(atOrigin)
  })

  describe("in an application that takes the tag with Bun", () => {
    const application = temporary("application")
    const folders = readdirSync(join(ROOT, "web", "svelte", "src")).filter((name) =>
      existsSync(join(ROOT, "web", "svelte", "src", name, "index.ts")),
    )

    beforeAll(() => {
      const from = pathToFileURL(place).href
      const svelte = JSON.parse(readFileSync(join(ROOT, "versions.json"), "utf8")).svelte.newest
      write(
        application,
        "package.json",
        JSON.stringify({
          name: "application",
          type: "module",
          dependencies: { "@pickman/svelte": `git+${from}#svelte-v${VERSION}`, svelte },
        }),
      )
      write(
        application,
        "application.svelte",
        `<script lang="ts">
  import { Theme } from '@pickman/svelte/theme'
</script>

<Theme mode="dark"><p>inside the theme</p></Theme>
`,
      )
      // Every folder with a path of its own, so that a component of a later ticket is tried as well.
      const everything = folders.map((name, at) => `import * as of${at} from "@pickman/svelte/${name}"`)
      write(
        application,
        "server.ts",
        `import { render } from "svelte/server"
import Application from "./application.svelte"
${everything.join("\n")}

export const page = render(Application)
export const exported = [${folders.map((_, at) => `Object.keys(of${at}).length`)}]
`,
      )
      write(application, "browser.ts", `import "@pickman/svelte/fonts.css"\nimport "./application.svelte"\n`)
      // The tools of this checkout build it, with the package and the Svelte of the application.
      write(
        application,
        "build.ts",
        `const checkout = Bun.argv[2]
const tool = (name: string) => import(Bun.resolveSync(name, checkout))
const { build } = await tool("vite")
const { svelte } = await tool("@sveltejs/vite-plugin-svelte")
const all = { root: import.meta.dir, configFile: false, logLevel: "error" }
const plugins = () => [svelte({ configFile: false })]
await build({ ...all, plugins: plugins(), build: { ssr: "server.ts", outDir: "server" } })
await build({
  ...all,
  plugins: plugins(),
  build: { rolldownOptions: { input: "browser.ts" }, outDir: "browser" },
})
const { page, exported } = await import("./server/server.js")
console.log(JSON.stringify({ body: page.body, head: page.head, exported }))
`,
      )
      const installed = runIn(application, ["bun", "install"])
      if (installed.code !== 0) throw new Error(`bun install ended with ${installed.code}: ${installed.text}`)
    }, SLOW)

    afterAll(() => forgetInBun(place, `svelte-v${VERSION}`), SLOW)

    test(
      "import { Theme } from '@pickman/svelte/theme' works, on a server and in the bundle of a browser",
      () => {
        const built = runIn(application, ["bun", "build.ts", ROOT])
        expect({ code: built.code, text: built.text }).toMatchObject({ code: 0 })
        const page = JSON.parse(lastLine(built.out) ?? "")
        expect(page.body).toContain("<p>inside the theme</p>")
        expect(page.head).toContain("--pm-color-primary-text")
        expect(page.exported).not.toContain(0)
        expect(page.exported.length).toBe(folders.length)
        const assets = readdirSync(join(application, "browser", "assets"))
        expect(assets.filter((name) => name.endsWith(".woff2"))).toHaveLength(2)
      },
      SLOW,
    )

    test.each([
      ["a bundler", "bundler", "esnext"],
      ["Node", "nodenext", "nodenext"],
    ])(
      "the types reach a program that finds its files as %s does",
      (_, moduleResolution, module) => {
        write(
          application,
          "types.ts",
          `import { Theme, getTheme } from "@pickman/svelte/theme"
import type { ComponentProps } from "svelte"
export const theme: string = getTheme
export const mode: ComponentProps<typeof Theme>["mode"] = "purple"
`,
        )
        const compilerOptions = {
          module,
          moduleResolution,
          target: "esnext",
          lib: ["esnext", "dom", "dom.iterable"],
          types: [],
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        }
        write(application, "tsconfig.json", JSON.stringify({ compilerOptions, files: ["types.ts"] }))
        const tsc = join(ROOT, "node_modules", "typescript", "bin", "tsc")
        const read = runIn(application, ["bun", tsc, "--project", ".", "--pretty", "false"])
        // A type that got lost on the way would be `any`, and `any` takes both.
        expect(read.out.trim().split("\n")).toEqual([
          "types.ts(3,14): error TS2322: Type '() => CurrentTheme' is not assignable to type 'string'.",
          `types.ts(4,14): error TS2322: Type '"purple"' is not assignable to type '"dark" | "light" | "system" | undefined'.`,
        ])
      },
      SLOW,
    )
  })
})
