// What the tests of the Flutter writer share: contracts in a design folder of their own, the files
// the writer makes of them, and a copy of the two Flutter packages that holds those files.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { ROOT, sandbox } from "../../../../check/sandbox"
import { componentNamed } from "../../../../contracts/names"
import { beside } from "../../../../contracts/test/trial"
import type { Contract, Gallery } from "../../../../contracts/types"
import { readTokens } from "../../../tokens"
import { write } from "../../../writers/look-flutter"

const parsed = (path: string) => JSON.parse(readFileSync(join(ROOT, path), "utf8"))

const flutterIs = (flutter: true | string, contract: Contract): Contract => ({
  ...contract,
  platforms: { ...contract.platforms, flutter },
})

/** Every contract of design/components/. */
const standing = (): Contract[] =>
  readdirSync(join(ROOT, "design", "components"))
    .filter((file) => file.endsWith(".json"))
    .map((file) => parsed(`design/components/${file}`))

/**
 * The contract that uses every form of the schema. The lists hold only the 26 names, so it takes
 * the one whose component has two forms as well.
 */
export const everyForm = (): Contract => ({
  ...parsed("tools/contracts/test/every-form.json"),
  name: "ToggleGroup",
})

/** Every contract of design/components/, turned on for Flutter. */
export const kit = (): Contract[] => standing().map((contract) => flutterIs(true, contract))

/** One contract of design/components/, turned on for Flutter. */
export const contractOf = (name: string): Contract =>
  flutterIs(true, parsed(`design/components/${componentNamed(name)!.file}.json`))

/** A small contract for whatever the one with every form does not hold. */
export const small = (name: string, more: Partial<Contract>): Contract => ({
  name,
  use: "Stands in for a component.",
  platforms: { web: "Not built yet.", flutter: true, egui: "Not built yet." },
  options: { label: { type: "string", required: true } },
  parts: { control: {} },
  access: { role: "button" },
  cases: [{ it: "is announced", do: [], expect: { access: { role: "button" } } }],
  ...more,
})

/**
 * The files the writer makes of these contracts, by their path. Those of the kit stand beside them,
 * not built, because a fixture may name a part of theirs.
 */
export function written(
  contracts: Contract[],
  galleries: Record<string, Gallery> = {},
): Record<string, string> {
  const root = mkdtempSync(join(tmpdir(), "pickman-look-"))
  try {
    const design = join(root, "design")
    for (const folder of ["components", "gallery"]) mkdirSync(join(design, folder), { recursive: true })
    for (const part of ["tokens", "component.schema.json"])
      cpSync(join(ROOT, "design", part), join(design, part), { recursive: true })
    const save = (folder: string, name: string, content: unknown) =>
      writeFileSync(join(design, folder, `${componentNamed(name)!.file}.json`), JSON.stringify(content))
    for (const contract of standing())
      save("components", contract.name, flutterIs("Not built yet.", beside(contract)))
    for (const contract of contracts) save("components", contract.name, contract)
    for (const [name, gallery] of Object.entries(galleries)) save("gallery", name, gallery)
    const files = write({ root, tokens: readTokens(design) })
    return Object.fromEntries(files.map(({ path, content }) => [path, content]))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

export const LIBRARY = "flutter/pickman/lib/src"
export const GALLERY = "flutter/gallery/lib"
export const MOUNTS = `${GALLERY}/mounts.g.dart`
export const EXPORTS = `${LIBRARY}/components.g.dart`

/** `PmIcon` comes with the theme of the kit. Until it stands there, a test brings its own. */
function icon(): Record<string, string> {
  const theme = join(ROOT, ...LIBRARY.split("/"), "theme")
  const files = readdirSync(theme).map((file) => readFileSync(join(theme, file), "utf8"))
  if (files.some((text) => text.includes("class PmIcon "))) return {}
  return {
    [`${LIBRARY}/theme/theme.dart`]: `
      import 'package:flutter/widgets.dart';
      import '../tokens/icons.dart';
      class PmIcon extends StatelessWidget {
        const PmIcon(this.icon, {super.key});
        final PmIconData icon;
        @override
        Widget build(BuildContext context) => const SizedBox.shrink();
      }
    `,
  }
}

/**
 * A copy of the repository with the package and the gallery of Flutter, but of the kit's components
 * only those that a test writes. `bun run check flutter` analyses it and runs its tests.
 */
export function flutterCopy(files: Record<string, string>): string {
  const manifest = "flutter/pickman/pubspec.yaml"
  const gallery = "flutter/gallery/pubspec.yaml"
  return sandbox({
    checks: ["32-flutter-analyze.ts", "33-flutter-tests.ts"],
    folders: ["tokens", "behavior", "theme"].map((folder) => `${LIBRARY}/${folder}`),
    files: [
      `${LIBRARY}/shared/look.dart`,
      "flutter/pickman/lib/pickman.dart",
      "flutter/gallery/pubspec.lock",
    ],
    write: {
      // Without the fonts, which no test here draws.
      [manifest]: readFileSync(join(ROOT, manifest), "utf8").split("\n# Cut by")[0]!,
      // Without the contracts, which only the cases read.
      [gallery]: readFileSync(join(ROOT, gallery), "utf8").split("\n# The contracts")[0]!,
      ...icon(),
      ...files,
    },
    git: true,
  })
}

/** The files of a component's page in the gallery: its first example, and its fixtures. */
export const page = (folder: string, ...fixtures: string[]): Record<string, string> => ({
  [`${GALLERY}/components/${folder}/example.dart`]: `
    import 'package:flutter/widgets.dart';
    Widget example(BuildContext context) => const SizedBox.shrink();
  `,
  ...Object.fromEntries(
    fixtures.map((fixture) => [
      `${GALLERY}/components/${folder}/${fixture}.dart`,
      `
        import 'package:flutter/widgets.dart';
        import '../../mounts.g.dart';
        Widget ${fixture}Fixture(Map<String, Object?> options, Emit emit) => const SizedBox.shrink();
      `,
    ]),
  ),
})
