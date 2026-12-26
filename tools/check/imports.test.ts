import { describe, expect, test } from "bun:test"

import { importsOfDart, importsOfWeb } from "./imports"

const lines = (read: { path: string; line: number }[]) => read.map(({ path, line }) => `${line} ${path}`)

describe("the imports of a file of the web", () => {
  test("every form of an import is read, with its line", () => {
    const text = [
      'import a, { b } from "./a"',
      "import type { C } from './c'",
      "import {",
      "  d,",
      '} from "./d"',
      'import "./e.css"',
      'export * from "./f"',
      'export { g } from "./g"',
      "const h = await import(/* later */ `./h`)",
      'type I = import("./i").I',
      'import data from "./j.json" with { type: "json" }',
      "",
    ].join("\n")
    expect(lines(importsOfWeb("all.ts", text))).toEqual([
      "1 ./a",
      "2 ./c",
      "5 ./d",
      "6 ./e.css",
      "7 ./f",
      "8 ./g",
      "9 ./h",
      "10 ./i",
      "11 ./j.json",
    ])
  })

  test("comments, texts, templates and patterns hide no import and make none", () => {
    const text = [
      '// import "./no"',
      '/* import "./no" */',
      "const text = 'import \"./no\"'",
      'const template = `import "./no" ${`${1}`} from "./no"`',
      "const pattern = /[\"'`/]/g",
      "const half = 4 / 2 / 1",
      'import "./yes"',
      "",
    ].join("\n")
    expect(lines(importsOfWeb("all.ts", text))).toEqual(["7 ./yes"])
  })

  test("a Svelte file is read in its scripts, its markup and its style", () => {
    const text = [
      '<!-- <script>import "./no"</script> -->',
      '<script lang="ts" generics="T extends Record<string, number>">',
      '  import A from "./A.svelte"',
      "</script>",
      "",
      "<p>Don't stop</p>",
      '{#await import("./later")}{/await}',
      "",
      "<style>",
      "  @import './look.css';",
      "</style>",
      "",
    ].join("\n")
    expect(lines(importsOfWeb("A.svelte", text))).toEqual(["3 ./A.svelte", "7 ./later", "10 ./look.css"])
  })

  test("a stylesheet is read in every form, and a plain name stands beside it", () => {
    const text = [
      '/* @import "./no.css"; */',
      '@import url("./a.css");',
      "@import url(../b.css) layer(x);",
      '@import "c.css";',
      "",
    ].join("\n")
    expect(lines(importsOfWeb("all.css", text))).toEqual(["2 ./a.css", "3 ../b.css", "4 ./c.css"])
  })
})

describe("the imports of a Dart file", () => {
  test("every form is read, both ways of a conditional one as well", () => {
    const text = [
      "library;",
      "import 'a.dart' as a show A;",
      'import "b.dart"',
      "    if (dart.library.io == 'true') 'c.dart';",
      "export 'd.dart' hide D;",
      "part 'e.g.dart';",
      "",
    ].join("\n")
    expect(lines(importsOfDart(text))).toEqual(["2 a.dart", "3 b.dart", "4 c.dart", "5 d.dart", "6 e.g.dart"])
  })

  test("comments and texts make none", () => {
    const text = [
      "/* /* */ import 'no.dart'; */",
      "const a = \"it's ${'import'} \";",
      "const b = r'\\';",
      "const c = '''",
      "import 'no.dart';",
      "''';",
      "export 'yes.dart';",
      "",
    ].join("\n")
    expect(lines(importsOfDart(text))).toEqual(["7 yes.dart"])
  })
})
