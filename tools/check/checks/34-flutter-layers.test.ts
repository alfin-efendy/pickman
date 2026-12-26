import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { ROOT, removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const MANIFEST = "flutter/pickman/pubspec.yaml"

/** The Flutter package with its real manifest and the files a test writes, by their path in it. */
const kit = (files: Record<string, string>, more: Record<string, string> = {}) =>
  sandbox({
    checks: ["34-flutter-layers.ts"],
    files: [MANIFEST],
    write: {
      ...Object.fromEntries(Object.entries(files).map(([path, text]) => [`flutter/pickman/${path}`, text])),
      ...more,
    },
    git: true,
  })

const passes = (place: string) => {
  const ran = runCheck(place, "flutter")
  expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
}

/** Fails with these failures and no other. */
const failsWith = (place: string, ...lines: string[]) => {
  const ran = runCheck(place, "flutter")
  expect(ran.code).toBe(1)
  for (const line of lines) expect(ran.text).toContain(line)
  expect(ran.text).toContain(`${lines.length} failure${lines.length === 1 ? "" : "s"} in`)
}

/** The manifest of the package with more entries under `dependencies`. */
const manifestWith = (...lines: string[]) => ({
  "pubspec.yaml": readFileSync(join(ROOT, MANIFEST), "utf8").replace(
    "\ndependencies:\n",
    `\ndependencies:\n${lines.map((line) => `  ${line}\n`).join("")}`,
  ),
})

describe("the layers of the Flutter package", () => {
  test(
    "a file in tokens that imports from behavior fails the check, with the file and the import",
    () => {
      failsWith(
        kit({ "lib/src/tokens/icons.dart": "library;\n\nimport '../behavior/words.dart';\n" }),
        "flutter/pickman/lib/src/tokens/icons.dart:3: imports `../behavior/words.dart`: values must not depend on behaviour",
      )
    },
    SLOW,
  )

  test(
    "a file in behavior that imports from a component fails the check, by either way to write it",
    () => {
      failsWith(
        kit({
          "lib/src/behavior/group.dart": "import '../tabs/tabs.dart' show PmTabsItem;\n",
          "lib/src/behavior/hover.dart": "export 'package:pickman/src/shared/press.dart';\n",
          "lib/src/behavior/words.dart": 'import "package:pickman/pickman.dart";\n',
        }),
        "flutter/pickman/lib/src/behavior/group.dart:1: imports `../tabs/tabs.dart`: behaviour must not depend on a component",
        "flutter/pickman/lib/src/behavior/hover.dart:1: imports `package:pickman/src/shared/press.dart`",
        "flutter/pickman/lib/src/behavior/words.dart:1: imports `package:pickman/pickman.dart`",
      )
    },
    SLOW,
  )

  test(
    "imports from a later layer to an earlier one pass, and so do Dart and the widgets of Flutter",
    () => {
      passes(
        kit({
          "lib/pickman.dart": "export 'src/button/button.dart';\nexport 'src/tokens/value.dart';\n",
          "lib/src/tokens/value.dart": "import 'dart:ui';\n",
          "lib/src/behavior/curve.dart": "import '../tokens/value.dart';\n",
          "lib/src/button/button.dart":
            "import 'package:flutter/widgets.dart';\nimport '../behavior/curve.dart';\nimport 'look.g.dart';\n",
        }),
      )
    },
    SLOW,
  )

  test(
    "a test file may import from every layer, and flutter_test",
    () => {
      const text =
        "import 'package:flutter_test/flutter_test.dart';\nimport 'package:pickman/src/behavior/words.dart';\n"
      passes(kit({ "test/tokens/icons_test.dart": text, "lib/src/tokens/icons_test.dart": text }))
    },
    SLOW,
  )
})

describe("circles of Flutter components", () => {
  test(
    "a circle of three components fails the check and is named, once",
    () => {
      failsWith(
        kit({
          "lib/src/button/button.dart": "import '../tooltip/tooltip.dart';\n",
          "lib/src/tooltip/tooltip.dart": "import '../shared/cut_text.dart';\n",
          "lib/src/shared/cut_text.dart": "import '../button/button.dart';\n",
        }),
        "a circle of components: button → tooltip → shared/cut-text → button",
      )
    },
    SLOW,
  )

  test(
    "the chain button, shared/cut-text, tooltip and shared/panel-stack passes",
    () => {
      passes(
        kit({
          "lib/src/button/button.dart": "import '../shared/cut_text.dart';\n",
          "lib/src/shared/cut_text.dart": "import '../tooltip/tooltip.dart';\n",
          "lib/src/tooltip/tooltip.dart": "import '../shared/panel_stack.dart';\n",
          "lib/src/shared/panel_stack.dart": "final panelStack = <Object>[];\n",
        }),
      )
    },
    SLOW,
  )
})

describe("what the Flutter package pulls into an application", () => {
  for (const library of ["material", "cupertino"]) {
    test(
      `an import of ${library} fails the check and names the file`,
      () => {
        failsWith(
          kit({ "lib/src/button/button.dart": `import 'package:flutter/${library}.dart' show Icons;\n` }),
          `flutter/pickman/lib/src/button/button.dart:1: imports \`package:flutter/${library}.dart\``,
        )
      },
      SLOW,
    )
  }

  test(
    "a comment or a text that speaks of material passes",
    () => {
      const words = [
        "/// Nothing here imports `material`:",
        "/// import 'package:flutter/material.dart';",
        "/* /* import 'package:flutter/material.dart'; */ */",
        "const example = '''",
        "import 'package:flutter/material.dart';",
        "''';",
        "",
      ].join("\n")
      passes(kit({ "lib/pickman.dart": words }))
    },
    SLOW,
  )

  test(
    "a dependency fails the check, with the package and the dependency",
    () => {
      failsWith(
        kit(manifestWith("collection: ^1.19.0")),
        "flutter/pickman/pubspec.yaml: pickman depends on `collection`",
      )
    },
    SLOW,
  )

  test(
    "an import of a package that the manifest does not name fails the check",
    () => {
      failsWith(
        kit({ "lib/src/tokens/value.dart": "import 'package:meta/meta.dart';\n" }),
        "flutter/pickman/lib/src/tokens/value.dart:1: imports `package:meta/meta.dart`",
      )
    },
    SLOW,
  )

  test(
    "a gallery may use Material and packages of its own",
    () => {
      passes(
        kit(
          {},
          {
            "flutter/gallery/pubspec.yaml": "name: pickman_gallery\ndependencies:\n  collection: ^1.19.0\n",
            "flutter/gallery/lib/main.dart": "import 'package:flutter/material.dart';\n",
          },
        ),
      )
    },
    SLOW,
  )
})
