import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { removeSandboxes, ROOT, runCheck, runCheckWith, runIn, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import type { Share } from "../types"
import { fromReport, GALLERY, playwright } from "./24-web-browser"
import type { Report } from "./24-web-browser"

afterEach(removeSandboxes)

const passing = [
  'import { expect, test } from "@playwright/test"',
  "",
  'test("the page says pickman", async ({ page }) => {',
  '  await page.setContent("<title>pickman</title><p>pickman</p>")',
  '  await expect(page).toHaveTitle("pickman")',
  "})",
  "",
].join("\n")

const failing = [
  'import { expect, test } from "@playwright/test"',
  "",
  'test("the page says something else", async ({ page }) => {',
  '  await page.setContent("<title>pickman</title><p>pickman</p>")',
  '  expect(await page.title()).toBe("nothing")',
  "})",
  "",
].join("\n")

/** A test of Bun's own runner, for the copies where both runners meet. */
const ofBun = [
  'import { expect, test } from "bun:test"',
  "",
  'test("one is one", () => expect(1).toBe(1))',
  "",
].join("\n")

const settings = ["web/gallery/playwright.config.ts", "web/gallery/package.json"]

const place = (write: Record<string, string> = {}, checks = ["24-web-browser.ts"], files = settings) =>
  sandbox({ checks, files, write, git: true })

/** Both runners of the web, as `bun run check web` starts them one after the other. */
const BOTH = ["23-web-tests.ts", "24-web-browser.ts"]

describe("the check for the browser tests of the web gallery", () => {
  test("a gallery with no browser test yet is a note, not a failure", () => {
    const ran = runCheck(place(), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).toContain("note")
  }, 300_000)

  test("passes while every browser test passes, and finds a new one by itself", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": passing }), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).not.toContain("no browser test yet")
  }, 300_000)

  test("a failing browser test fails the check and names the test, its file and its line", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": failing }), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain(
      'web/gallery/tests/trial.spec.ts:3:1: the browser test "the page says something else"',
    )
    expect(ran.text).toContain("1 failure in")
  }, 300_000)

  test("a test beside settings that are gone fails the check: no runner would start it", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": passing }, undefined, []), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("playwright.config.ts")
  }, 300_000)

  test("a folder whose files Playwright takes for no test fails the check", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.ts": passing }), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("No tests found")
  }, 300_000)
})

test("a run without a report says why, not what another run found, and a red run leaves no report behind", () => {
  // The settings write down where the report of their run goes. Once `other` names a place, they put the
  // report of another run there and break down.
  const settings = String.raw`import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
const at = (name) => join(import.meta.dirname, name)
writeFileSync(at("own"), process.env.PLAYWRIGHT_JSON_OUTPUT_FILE)
if (existsSync(at("other"))) {
  const other = readFileSync(at("other"), "utf8")
  mkdirSync(dirname(other), { recursive: true })
  writeFileSync(other, '{ "config": {}, "suites": [], "errors": [{ "message": "of another run" }] }')
  throw new Error("no settings today")
}
export default { testDir: "tests" }
`
  const where = place({
    "web/gallery/tests/trial.spec.ts": failing,
    "web/gallery/playwright.config.ts": settings,
    // In a temporary folder of its own, so that the other report goes with the copy.
    "temp/keep": "",
  })
  const temp = join(where, "temp")
  const env = { ...(process.env as Record<string, string>), TEMP: temp, TMP: temp, TMPDIR: temp }
  const first = runCheckWith(where, env, "web")
  const report = readFileSync(join(where, "web/gallery/own"), "utf8")
  const isLeft = existsSync(dirname(report))
  writeFileSync(join(where, "web/gallery/other"), report)
  const second = runCheckWith(where, env, "web")
  expect({
    first: first.text.includes('the browser test "the page says something else" fails'),
    isLeft,
    code: second.code,
    fallback: second.text.includes("web/gallery: playwright test ended with 1: "),
    why: second.text.includes("no settings today"),
    another: second.text.includes("outside every test: of another run"),
  }).toEqual({ first: true, isLeft: false, code: 1, fallback: true, why: true, another: false })
}, 300_000)

/** Tests that fail in the ways in which a message could mislead the check, or say too much. */
const MARKER = "marker-of-a-secret"
const misleading = String.raw`import { readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

test("is refused", async ({ request }) => {
  await request.get("http://127.0.0.1:9/", { headers: { Authorization: "Bearer ${MARKER}" } })
})
test("has steps", () => {
  throw new Error("These steps failed:\n1) was not visible\n2) was not focusable")
})
test("has no name", () => {
  throw Object.assign(new Error("1) no button"), { name: "" })
})
test("throws a text", () => {
  throw "only a text"
})
test.describe("a group", () => {
  test("differs", () => {
    const same = { a: "the same", b: "the same", c: "the same", d: "the same", e: "the same", f: "the same" }
    const long = Object.fromEntries(Object.keys(same).map((key) => [key.repeat(40), "the same"]))
    expect([{ ...long, z: 1 }]).toEqual([{ ...long, z: 2 }])
  })
})
test("misses a file", () => {
  readFileSync(join(import.meta.dirname, "nowhere.txt"))
})
test("fails twice", () => {
  expect.soft(1).toBe(2)
  // The report has the code of this error in its message.
  expect.soft(3, "Bearer ${MARKER}".slice(0, 6)).toBe(4)
})
`

describe("what the check says of tests that fail in Playwright", () => {
  for (const colour of ["0", "1"])
    test(`is the reason of each, and nothing of a log or of another test, with FORCE_COLOR=${colour}`, () => {
      const where = place({ "web/gallery/tests/trial.spec.ts": misleading })
      const ran = runCheckWith(
        where,
        { ...(process.env as Record<string, string>), FORCE_COLOR: colour },
        "web",
      )
      const lines = ran.text.split(/\r?\n/).map((line) => line.trim())
      const said = (name: string) => {
        const own = lines.filter((line) => line.includes(`the browser test "${name}" fails in chromium`))
        return own.map((line) => line.slice(line.indexOf(" in chromium") + " in chromium".length))
      }
      const short = said("a group › differs")[0] ?? ""
      expect({
        code: ran.code,
        marker: ran.text.includes(MARKER),
        refused: said("is refused"),
        steps: said("has steps"),
        nameless: said("has no name"),
        text: said("throws a text"),
        differs: [/- "z": 2, \/ \+ "z": 1,/.test(short), short.length < 420],
        file: said("misses a file"),
        twice: said("fails twice"),
        count: ran.text.includes("7 failures in"),
      }).toEqual({
        code: 1,
        marker: false,
        // On Bun and on Node, Playwright names the call in two ways.
        refused: [expect.stringMatching(/^: Error: \S*get: connect ECONNREFUSED 127\.0\.0\.1:9$/)],
        steps: [": Error: These steps failed: / 1) was not visible / 2) was not focusable"],
        nameless: [": 1) no button"],
        text: [": 'only a text'"],
        differs: [true, true],
        file: [": Error: ENOENT: no such file or directory, open 'web/gallery/tests/nowhere.txt'"],
        twice: [
          ": Error: expect(received).toBe(expected) // Object.is equality / Expected: 2 / Received: 1 / Error: Bearer / expect(received).toBe(expected) // Object.is equality / Expected: 4 / Received: 3",
        ],
        count: true,
      })
    }, 300_000)
})

describe("the two runners of the web, side by side", () => {
  const write = { "web/svelte/src/behavior/trial.test.ts": ofBun }

  test("one passing browser test is green in the check and in `bun test tools web`", () => {
    const where = place({ ...write, "web/gallery/tests/trial.spec.ts": passing }, BOTH)
    const checked = runCheck(where, "web")
    expect({ code: checked.code, text: checked.text }).toMatchObject({ code: 0 })
    const tested = runIn(where, ["bun", "test", "tools", "web"])
    expect({ code: tested.code, text: tested.text }).toMatchObject({ code: 0 })
  }, 300_000)

  test("one failing browser test is the only failure, and it is named", () => {
    const ran = runCheck(place({ ...write, "web/gallery/tests/trial.spec.ts": failing }, BOTH), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain('the browser test "the page says something else"')
    expect(ran.text).toContain("1 failure in")
  }, 300_000)

  test("every name Bun takes for a test is collected by exactly one of them, in any folder", () => {
    const names = [
      ".test.ts",
      ".spec.ts",
      "_test.ts",
      "_spec.ts",
      ".test.tsx",
      ".spec.js",
      ".test.mjs",
      ".spec.mts",
    ]
    const folders = [
      "web/gallery/tests",
      "web/gallery/tests/deep",
      "web/gallery/src",
      "web/svelte/src",
      "tools/trial",
    ]
    const files: Record<string, string> = {}
    const wanted: string[] = []
    for (const folder of folders) {
      for (const name of names) {
        const title = `${folder} ${name}`
        const from = folder.startsWith("web/gallery/tests") ? "@playwright/test" : "bun:test"
        files[`${folder}/trial${name}`] = [
          `import { expect, test } from "${from}"`,
          `test("${title}", () => expect(1).toBe(2))`,
          "",
        ].join("\n")
        wanted.push(title)
      }
    }
    const ran = runCheck(place(files, BOTH), "web")
    const times = (title: string) => ran.text.split("\n").filter((line) => line.includes(`"${title}"`)).length
    // The whole output first, so that a checkout without Playwright says that it is not installed.
    expect(ran.text).toContain(`${wanted.length} failures in`)
    expect(wanted.filter((title) => times(title) !== 1)).toEqual([])
  }, 300_000)
})

/** Every test that Playwright would run, in each browser, for the whole run or for one share. */
function listed(share?: Share): string[] {
  const folder = mkdtempSync(join(tmpdir(), "pickman-listed-"))
  try {
    const report = join(folder, "report.json")
    const ran = runIn(
      join(ROOT, ...GALLERY.split("/")),
      [...playwright(share), "--list", "--reporter=json"],
      {
        ...(process.env as Record<string, string>),
        PLAYWRIGHT_JSON_OUTPUT_FILE: report,
      },
    )
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    const names: string[] = []
    const walk = ({ title, specs, suites }: Report["suites"][number], around: string) => {
      const here = `${around} › ${title}`
      for (const spec of specs)
        for (const { projectName } of spec.tests)
          names.push(`${projectName} ${spec.file}:${spec.line} ${here} › ${spec.title}`)
      for (const suite of suites ?? []) walk(suite, here)
    }
    for (const suite of (JSON.parse(readFileSync(report, "utf8")) as Report).suites) walk(suite, "")
    return names.sort()
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

describe("the shares of the browser tests", () => {
  test(
    "hold together every test in every browser that the whole run holds, and none twice",
    () => {
      const whole = listed()
      const shares = [listed({ index: 1, count: 2 }), listed({ index: 2, count: 2 })]
      expect(new Set(whole.map((name) => name.split(" ")[0]))).toEqual(
        new Set(["chromium", "firefox", "webkit"]),
      )
      expect(new Set(whole).size).toBe(whole.length)
      for (const share of shares) expect(share.length).toBeLessThan(whole.length)
      expect(shares.flat().sort()).toEqual(whole)
    },
    SLOW,
  )

  test("pass with a note when there is no test left for one of them", () => {
    const where = place({ "web/gallery/tests/trial.spec.ts": passing })
    const share = (of: string) => runCheck(where, "--only", "24-web-browser", "--shard", of)
    const [first, second] = [share("1/2"), share("2/2")]
    expect({ code: first.code, text: first.text }).toMatchObject({ code: 0 })
    expect(first.text).not.toContain("has no browser test")
    expect({ code: second.code, text: second.text }).toMatchObject({ code: 0 })
    expect(second.text).toContain("note  share 2 of 2 has no browser test")
  }, 300_000)
})

describe("what the report of Playwright says", () => {
  type Test = Report["suites"][number]["specs"][number]["tests"][number]
  const ROOT = "C:\\two words\\pickman"
  /** A report with one failing test in `button.spec.ts`, as Windows writes it. */
  const report = (test: Partial<Test> = {}, errors: Report["errors"] = []): Report => ({
    config: { rootDir: "C:/two words/pickman/web/gallery/tests" },
    suites: [
      {
        title: "cases/button.spec.ts",
        specs: [],
        suites: [
          {
            title: "Button",
            specs: [
              {
                title: "is pressed",
                file: "cases/button.spec.ts",
                line: 12,
                column: 3,
                tests: [
                  {
                    projectName: "firefox",
                    status: "unexpected",
                    expectedStatus: "passed",
                    results: [],
                    ...test,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    errors,
  })
  /** What the check says of a test with these errors. The report has the first without its code as well. */
  const reasonOf = (first: string, ...others: string[]) => {
    const errors = [first, ...others].map((message) => ({ message }))
    const [failure] = fromReport(report({ results: [{ error: { message: first }, errors }] }), ROOT)
    return failure?.reason.replace('the browser test "Button › is pressed" fails in firefox', "")
  }

  test("is one failure for each browser, at the place of the test and under its whole name", () => {
    const place = "web/gallery/tests/cases/button.spec.ts:12:3"
    expect(fromReport(report(), ROOT)).toEqual([
      { place, reason: 'the browser test "Button › is pressed" fails in firefox' },
    ])
    expect(fromReport(report({ projectName: "" }), ROOT)).toEqual([
      { place, reason: 'the browser test "Button › is pressed" fails' },
    ])
    const linux = { ...report(), config: { rootDir: "/home/me/pickman/web/gallery/tests" } }
    expect(fromReport(linux, "/home/me/pickman")[0]?.place).toBe(place)
  })

  test("is nothing for a test that passes or is skipped", () => {
    for (const status of ["expected", "skipped", "flaky"])
      expect(fromReport(report({ status }), ROOT)).toEqual([])
  })

  test("is the first error and the second, without the code and the stack", () => {
    const code = "\n\n  2 | import a\n> 3 |   secret()\n    |   ^\n    at C:\\elsewhere\\a.ts:3:3"
    expect(
      reasonOf(
        "\u001b[2K\u001b[31mTest timeout of 300ms exceeded.\u001b[39m\u0007",
        `Error: no${code}`,
        "third",
      ),
    ).toBe(": Test timeout of 300ms exceeded. / Error: no")
    expect(reasonOf("Error: one", "Error: two\n    at run (C:\\elsewhere\\a.ts:3:3)")).toBe(
      ": Error: one / Error: two",
    )
  })

  test("ends before a log, whose lines hold the headers of a request", () => {
    const log = "\u001b[2m  - Authorization: Bearer marker\u001b[22m"
    for (const title of ["Call log:", "Call Log:", "Browser logs:"])
      expect(reasonOf(`Error: refused\n${title}\n${log}`, `Error: closed\n${title}\n${log}`)).toBe(
        ": Error: refused / Error: closed",
      )
  })

  test("keeps the lines of a message that begin with a number", () => {
    expect(reasonOf("Error: failed:\n1) not visible\n2 of 3 rows")).toBe(
      ": Error: failed: / 1) not visible / 2 of 3 rows",
    )
  })

  test("keeps what changed when a difference is too long, and not what stands around it", () => {
    const around = Array.from({ length: 30 }, (_, at) => `      "same ${at}": 1,`)
    const lines = [
      "- Expected  - 1",
      "+ Received  + 1",
      "",
      "@@ -5,8 +5,8 @@",
      ...around,
      "-  a: 2",
      "+  a: 1",
    ]
    expect(reasonOf(["Error: not equal", "", ...lines, "      - a dash"].join("\n"))).toBe(
      ": Error: not equal / - Expected - 1 / + Received + 1 / - a: 2 / + a: 1",
    )
    expect(reasonOf(`Error: ${"long ".repeat(200)}`)).toEndWith("…")
  })

  test("names a file of the repository by its path from the root", () => {
    const message =
      "Error: no 'C:\\two words\\pickman\\web\\a.ts', c:/two words/pickman/web/b.ts or C:\\else\\c.ts"
    expect(reasonOf(message)).toBe(": Error: no 'web/a.ts', web/b.ts or C:\\else\\c.ts")
    expect(reasonOf("Error: file:///C:/two words/pickman/web/a.ts")).toBe(": Error: web/a.ts")
  })

  test("is that a test passes which is meant to fail", () => {
    const meant = report({ expectedStatus: "failed", results: [{ status: "passed", errors: [] }] })
    expect(fromReport(meant, ROOT)[0]?.reason).toEndWith(
      "fails in firefox: it is meant to be failed, and is passed",
    )
  })

  test("is an error outside every test too, beside the failures", () => {
    const file = "C:\\two words\\pickman\\web\\gallery\\tests\\a.spec.ts"
    const errors = [
      { message: `SyntaxError: ${file}: no end`, location: { file, line: 6, column: 2 } },
      { message: "Error: the worker went away", location: { file: "<anonymous>", line: 1, column: 1 } },
      { value: "'a text'" },
    ]
    expect(fromReport(report({}, errors), ROOT).slice(1)).toEqual([
      {
        place: "web/gallery/tests/a.spec.ts:6:2",
        reason: "outside every test: SyntaxError: web/gallery/tests/a.spec.ts: no end",
      },
      { place: "web/gallery", reason: "outside every test: Error: the worker went away" },
      { place: "web/gallery", reason: "outside every test: 'a text'" },
    ])
  })
})
