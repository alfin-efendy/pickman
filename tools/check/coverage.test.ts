// The check of coverage on copies of the repository with one gap each. The copies hold what the runners
// write in a run in which every case has passed, and no runner starts.

import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { PLATFORMS, type Contract, type Platform } from "../contracts/types"
import { GENERATED_BY } from "../generate/types"
import { coverageOn } from "./coverage"
import { ROOT, removeSandboxes, runCheck, sandbox } from "./sandbox"
import { SLOW } from "./slow"
import type { Versions } from "./types"

afterEach(removeSandboxes)

const CHECKS = ["29-web-coverage.ts", "39-flutter-coverage.ts", "49-rust-coverage.ts"]
const PART = { web: "web", flutter: "flutter", egui: "rust" } as const
const ON = { web: "on the web", flutter: "in Flutter", egui: "in egui" }

/** A contract of the repository, on every platform, whatever is built there today. */
const contractOf = (file: string) =>
  ({
    ...JSON.parse(readFileSync(join(ROOT, "design", "components", `${file}.json`), "utf8")),
    platforms: { web: true, flutter: true, egui: true },
  }) as Contract

type Case = { name: string; result: string; reason?: string }

const written = (component: string, platform: Platform, cases: Case[]) => ({
  [`build/cases/${platform}/${component}.json`]: JSON.stringify({ component, platform, cases }),
})
const passed = (component: string): Case[] =>
  contractOf(component).cases.map(({ it }) => ({ name: it, result: "passed" }))

/** Every piece of a component on the three platforms, with as little in it as the check asks for. */
const pieces = (file: string, name: string): Record<string, string> => ({
  [`design/components/${file}.json`]: JSON.stringify(contractOf(file)),
  [`design/gallery/${file}.json`]: JSON.stringify({ examples: [{ name: "first" }] }),
  [`docs/components/${file}.md`]: `# ${name}`,
  [`web/svelte/src/${file}/index.ts`]: `export { default as ${name} } from "./${file}.svelte"
`,
  [`web/gallery/src/components/${file}/example.svelte`]: "",
  [`web/svelte/docs/${file}.md`]: `# ${name}`,
  [`flutter/pickman/lib/src/${file}/${file}.dart`]: `class Pm${name} extends StatelessWidget {}
`,
  [`flutter/gallery/lib/components/${file}/example.dart`]: "",
  [`flutter/pickman/docs/${file}.md`]: `# ${name}`,
  [`rust/crates/egui/src/components/${file}.rs`]: `pub struct ${name}<'a> {}
`,
  [`rust/gallery/src/components/${file}/example.rs`]: "",
  [`rust/crates/egui/docs/${file}.md`]: `# ${name}`,
  ...Object.assign({}, ...PLATFORMS.map((platform) => written(file, platform, passed(file)))),
})

/**
 * The repository after a run in which everything has passed. Only two components stand in it, so that
 * neither one that is built later nor a gap in this checkout changes what these tests see.
 */
const copy = (write: Record<string, string> = {}, checks = CHECKS, git = false) =>
  sandbox({
    // The generator reads the rule of the accent from there.
    folders: ["web/svelte/src/behavior"],
    write: { ...pieces("button", "Button"), ...pieces("switch", "Switch"), ...write },
    checks,
    git,
    modules: false,
  })

const saysOf = (root: string, platform: Platform) =>
  coverageOn(platform, { root, versions: {} as Versions }).failures.map(
    ({ place, reason }) => `${place}: ${reason}`,
  )
const without = (root: string, ...paths: string[]) => {
  for (const path of paths) rmSync(join(root, ...path.split("/")), { recursive: true })
  return root
}

/** What stands for each of the three on each platform, for Switch. */
const FILES = {
  code: {
    web: "web/svelte/src/switch/index.ts",
    flutter: "flutter/pickman/lib/src/switch/switch.dart",
    egui: "rust/crates/egui/src/components/switch.rs",
  },
  page: {
    web: "web/gallery/src/components/switch/example.svelte",
    flutter: "flutter/gallery/lib/components/switch/example.dart",
    egui: "rust/gallery/src/components/switch/example.rs",
  },
  docs: {
    web: "web/svelte/docs/switch.md",
    flutter: "flutter/pickman/docs/switch.md",
    egui: "rust/crates/egui/docs/switch.md",
  },
}

describe("a component that its contract names on a platform", () => {
  test("passes when every piece of it is there", () => {
    const root = copy()
    for (const platform of PLATFORMS) expect(saysOf(root, platform), platform).toEqual([])
  })

  for (const platform of PLATFORMS) {
    const on = `Switch ${ON[platform]}`

    test(`fails without its code ${ON[platform]}, and there alone`, () => {
      const root = without(copy(), FILES.code[platform])
      expect(saysOf(root, platform)).toEqual([`${FILES.code[platform]}: ${on}: its code is missing`])
      for (const other of PLATFORMS.filter((other) => other !== platform))
        expect(saysOf(root, other), other).toEqual([])
    })

    test(`fails without a passing case ${ON[platform]}`, () => {
      const says = `design/components/switch.json: ${on}: no case has passed`
      const root = without(copy(), `build/cases/${platform}/switch.json`)
      expect(saysOf(root, platform)).toEqual([says])
      const failed = passed("switch").map((one) => ({ ...one, result: "failed", reason: "no" }))
      expect(saysOf(copy(written("switch", platform, failed)), platform)).toEqual([says])
    })

    test(`fails without its gallery page ${ON[platform]}`, () => {
      const root = without(copy(), FILES.page[platform])
      expect(saysOf(root, platform)).toEqual([`${FILES.page[platform]}: ${on}: its gallery page is missing`])
    })

    test(`fails without its documentation page ${ON[platform]}`, () => {
      const root = without(copy(), FILES.docs[platform])
      expect(saysOf(root, platform)).toEqual([
        `${FILES.docs[platform]}: ${on}: its documentation page is missing`,
      ])
    })
  }

  test("fails when the page of all platforms or the examples of the gallery are missing", () => {
    const root = without(copy(), "docs/components/switch.md", "design/gallery/switch.json")
    for (const platform of PLATFORMS)
      expect(saysOf(root, platform).sort()).toEqual([
        `design/gallery/switch.json: Switch ${ON[platform]}: its gallery page has no examples`,
        `docs/components/switch.md: Switch ${ON[platform]}: its documentation page is missing`,
      ])
  })

  test("fails for a file of code that does not hold the component", () => {
    for (const platform of PLATFORMS)
      expect(saysOf(copy({ [FILES.code[platform]]: "// Switch\n" }), platform)).toEqual([
        `${FILES.code[platform]}: Switch ${ON[platform]}: its code is missing`,
      ])
  })

  test("fails for a file of the web that exports no component, whatever else names it", () => {
    const nothing = [
      "export {}\n// Switch comes later\n",
      "export type Switch = never\n",
      'export { type Switch } from "./look"\n',
      'export type { Switch } from "./look"\n',
    ]
    for (const index of nothing)
      expect(saysOf(copy({ [FILES.code.web]: index }), "web"), index).toEqual([
        `${FILES.code.web}: Switch on the web: its code is missing`,
      ])
    // A list that is too long for one line.
    const long = 'export {\n  type SwitchOptions,\n  default as Switch,\n} from "./switch.svelte"\n'
    expect(saysOf(copy({ [FILES.code.web]: long }), "web")).toEqual([])
  })

  test("fails for a fixture that a case or an example stands in, and for no other", () => {
    const contract = contractOf("switch")
    const fixtures = Object.fromEntries(
      ["in-a-card", "in-a-row", "of-nobody"].map((name) => [name, { about: name, uses: {} }]),
    )
    const [first, ...others] = contract.cases
    const cases = [{ ...first!, fixture: "in-a-card" }, ...others]
    const examples = [{ name: "on" }, { name: "row", fixture: "in-a-row", only: ["egui"] }]
    const root = copy({
      "design/components/switch.json": JSON.stringify({ ...contract, fixtures, cases }),
      "design/gallery/switch.json": JSON.stringify({ examples }),
      "flutter/gallery/lib/components/switch/in_a_card.dart": "",
    })
    const says = (platform: Platform, path: string, name: string) =>
      `${path}: Switch ${ON[platform]}: the fixture ${name} of its gallery page is missing`
    expect(saysOf(root, "web")).toEqual([
      says("web", "web/gallery/src/components/switch/in-a-card.svelte", "in-a-card"),
    ])
    expect(saysOf(root, "flutter")).toEqual([])
    expect(saysOf(root, "egui")).toEqual([
      says("egui", "rust/gallery/src/components/switch/in_a_card.rs", "in-a-card"),
      says("egui", "rust/gallery/src/components/switch/in_a_row.rs", "in-a-row"),
    ])
  })
})

describe("the cases of a component", () => {
  test("are the same on the three platforms: one that is lost or added fails there", () => {
    const [lost, ...others] = passed("button")
    const root = copy({
      ...written("button", "flutter", others),
      ...written("button", "egui", [...passed("button"), { name: "dances", result: "passed" }]),
    })
    const place = "design/components/button.json: Button"
    expect(saysOf(root, "web")).toEqual([])
    expect(saysOf(root, "flutter")).toEqual([`${place} in Flutter: the case "${lost!.name}" did not run`])
    expect(saysOf(root, "egui")).toEqual([
      `${place} in egui: the case "dances" ran, and its contract does not have it`,
    ])
  })

  /** Switch with these cases, each for the platforms that its `only` names. */
  const some = (only: (Platform[] | undefined)[]) => {
    const contract = contractOf("switch")
    const cases = only.map((only, index) => ({ ...contract.cases[index]!, it: `case ${index}`, only }))
    return { "design/components/switch.json": JSON.stringify({ ...contract, cases }) }
  }
  const ran = (platform: Platform, ...results: string[]) =>
    written(
      "switch",
      platform,
      results.map((result, index) => ({ name: `case ${index}`, result })),
    )

  test("count with `only` for the platforms that it names", () => {
    const root = copy({
      ...some([undefined, ["web"]]),
      ...ran("web", "passed", "passed"),
      ...ran("flutter", "passed", "left out"),
      ...ran("egui", "left out", "left out"),
    })
    expect(saysOf(root, "web")).toEqual([])
    expect(saysOf(root, "flutter")).toEqual([])
    expect(saysOf(root, "egui")).toEqual([
      "design/components/switch.json: Switch in egui: no case has passed",
      'design/components/switch.json: Switch in egui: the case "case 0" was left out, and its contract has it here',
    ])
  })

  test("fail on a platform that none of them is for", () => {
    const root = copy({ ...some([["web"], ["web", "egui"]]), ...ran("flutter", "left out", "left out") })
    expect(saysOf(root, "flutter")).toEqual([
      "design/components/switch.json: Switch in Flutter: its contract has no case for this platform",
    ])
  })
})

describe("a platform with a reason", () => {
  const because = (platform: Platform, reason: string) => {
    const contract = contractOf("switch")
    const platforms = { ...contract.platforms, [platform]: reason }
    return { "design/components/switch.json": JSON.stringify({ ...contract, platforms }) }
  }

  /** The folder of the component in the kit, and the one of its pages in the gallery. */
  const FOLDERS = {
    web: ["web/svelte/src/switch", "web/gallery/src/components/switch"],
    flutter: ["flutter/pickman/lib/src/switch", "flutter/gallery/lib/components/switch"],
    egui: ["rust/crates/egui/src/components/switch", "rust/gallery/src/components/switch"],
  }
  /** Nothing of Switch stands on the platform but these files. */
  const alone = (platform: Platform, reason: string, write: Record<string, string>) => {
    const root = without(copy(because(platform, reason)), FILES.code[platform], FILES.page[platform])
    for (const [path, content] of Object.entries(write)) {
      mkdirSync(join(root, dirname(path)), { recursive: true })
      writeFileSync(join(root, path), content)
    }
    return root
  }
  const isHere = (path: string, platform: Platform, reason: string) =>
    `${path}: Switch ${ON[platform]}: this is here, and its contract says "${reason}"`

  test("fails when it says that nothing is built yet and the code is there", () => {
    const reason = "Not built yet."
    for (const platform of PLATFORMS)
      expect(saysOf(copy(because(platform, reason)), platform)).toEqual([
        isHere(FILES.code[platform], platform, reason),
        isHere(FILES.page[platform], platform, reason),
      ])
  })

  test("fails for any file of the component, in the kit or in the gallery, and names it", () => {
    const reason = "A desktop has menus."
    for (const platform of PLATFORMS) {
      const files = FOLDERS[platform].flatMap((folder) => [
        `${folder}/deeper/other.txt`,
        `${folder}/other.txt`,
      ])
      const root = alone(platform, reason, Object.fromEntries(files.map((file) => [file, ""])))
      expect(saysOf(root, platform)).toEqual(files.map((file) => isHere(file, platform, reason)))
    }
  })

  test("says of a look that is left over that nothing takes it away by itself", () => {
    const looks = { web: "look.css", flutter: "look.g.dart", egui: "look.rs" }
    for (const platform of PLATFORMS) {
      const look = `${FOLDERS[platform][0]}/${looks[platform]}`
      const root = alone(platform, "Not built yet.", { [look]: `/* ${GENERATED_BY} */\n` })
      expect(saysOf(root, platform)).toEqual([
        `${isHere(look, platform, "Not built yet.")}. \`bun run generate\` does not take it away, so delete it`,
      ])
    }
  })

  test("passes with a folder that is empty, or whose files git does not track", () => {
    for (const platform of PLATFORMS) {
      const root = without(
        copy(because(platform, "Not built yet."), CHECKS, true),
        FILES.code[platform],
        FILES.page[platform],
      )
      const [kit, gallery] = FOLDERS[platform]
      mkdirSync(join(root, kit!), { recursive: true })
      mkdirSync(join(root, gallery!), { recursive: true })
      expect(saysOf(root, platform)).toEqual([])
      const loose = `${kit}/loose.txt`
      writeFileSync(join(root, loose), "")
      expect(saysOf(root, platform)).toEqual([])
      Bun.spawnSync(["git", "add", loose], { cwd: root })
      expect(saysOf(root, platform)).toEqual([isHere(loose, platform, "Not built yet.")])
    }
  })

  for (const reason of ["A desktop has menus.", "Not built yet."])
    test(`passes with "${reason}" and no code, whatever else is missing`, () => {
      for (const platform of PLATFORMS) {
        const root = copy(because(platform, reason))
        without(root, FILES.code[platform], FILES.page[platform], `build/cases/${platform}/switch.json`)
        expect(saysOf(root, platform)).toEqual([])
      }
    })
})

describe("bun run check", () => {
  test(
    "ends with 1 and names the component, the platform and what is missing",
    () => {
      const root = copy()
      const whole = runCheck(root)
      expect(whole.text).toContain("no failure in 3 checks of 5 parts")
      expect(whole.code).toBe(0)
      for (const platform of PLATFORMS) {
        const page = FILES.page[platform]
        const kept = readFileSync(join(root, page))
        rmSync(join(root, page))
        const ran = runCheck(root, PART[platform])
        expect(ran.code).toBe(1)
        expect(ran.text).toContain(`${page}: Switch ${ON[platform]}: its gallery page is missing`)
        writeFileSync(join(root, page), kept)
      }
    },
    SLOW,
  )

  test(
    "does not count what an earlier run wrote of the cases",
    () => {
      const tests = ["24-web-browser.ts", "33-flutter-tests.ts", "43-rust-tests.ts"]
      // The copy has the results and no tests, so nothing writes them anew.
      const ran = runCheck(copy({}, [...tests, ...CHECKS]))
      for (const platform of PLATFORMS)
        for (const name of ["Button", "Switch"])
          expect(ran.text).toContain(`${name} ${ON[platform]}: no case has passed`)
      expect(ran.code).toBe(1)
    },
    SLOW,
  )
})
