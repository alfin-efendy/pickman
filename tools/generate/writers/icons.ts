// Writes the icons of design/icons/ in the form of each platform: the paths of SVG for the web, and
// for Flutter and egui, which read no SVG, the points of each line.

import { join } from "node:path"

import { flatten, GRID, LINE, readIcons } from "../icons"
import type { Icon } from "../icons"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
const capital = (name: string) => name.replace(/^./, (letter) => letter.toUpperCase())

/** One line of the icon on each line of the file, with its points as a language writes them. */
const linesOf = (icon: Icon, point: (x: string, y: string) => string, open: string) =>
  icon.paths
    .flatMap(flatten)
    .map((line) => `${open}[${line.map(([x, y]) => point(float(x), float(y))).join(", ")}],`)

function web(icons: Icon[]): string[] {
  return [
    `// ${GENERATED_BY}`,
    "",
    "/** The icons of the kit. */",
    "export type IconName =",
    ...icons.map(({ name }) => `  | "${name}"`),
    "",
    "/** The side of the grid that the paths stand on. */",
    `export const iconGrid = ${GRID}`,
    "",
    "/** How wide a line is, on that grid. Its ends and corners are round. */",
    `export const iconLine = ${LINE}`,
    "",
    "/** The `d` of each path of an icon. A path is a line: it is drawn, and never filled. */",
    "export const iconPaths: Readonly<Record<IconName, readonly string[]>> = {",
    ...icons.flatMap(({ name, paths }) => [`  ${name}: [`, ...paths.map((path) => `    "${path}",`), "  ],"]),
    "}",
    "",
  ]
}

function dart(icons: Icon[]): string[] {
  return [
    `// ${GENERATED_BY}`,
    "",
    "import 'dart:ui';",
    "",
    "/// An icon of the kit, as lines on a grid of [PmIcons.grid].",
    "class PmIconData {",
    "  const PmIconData(this.lines);",
    "",
    "  /// The points of each line. A line is open: it is drawn, and never filled.",
    "  final List<List<Offset>> lines;",
    "}",
    "",
    "/// The icons of the kit.",
    "abstract final class PmIcons {",
    "  /// The side of the grid that the points stand on.",
    `  static const double grid = ${float(GRID)};`,
    "",
    "  /// How wide a line is, on that grid. Its ends and corners are round.",
    `  static const double line = ${float(LINE)};`,
    ...icons.flatMap((icon) => [
      "",
      `  static const PmIconData ${icon.name} = PmIconData([`,
      ...linesOf(icon, (x, y) => `Offset(${x}, ${y})`, "    "),
      "  ]);",
    ]),
    "",
    "  /// Every icon by its name.",
    "  static const Map<String, PmIconData> all = {",
    ...icons.map(({ name }) => `    '${name}': ${name},`),
    "  };",
    "}",
    "",
  ]
}

function rust(icons: Icon[]): string[] {
  return [
    `// ${GENERATED_BY}`,
    "",
    "//! The icons of the kit, as lines on a grid of `Icon::GRID`.",
    "",
    "/// An icon of the kit.",
    "#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]",
    "pub enum Icon {",
    ...icons.map(({ name }) => `    ${capital(name)},`),
    "}",
    "",
    "impl Icon {",
    "    /// The side of the grid that the points stand on.",
    `    pub const GRID: f32 = ${float(GRID)};`,
    "",
    "    /// How wide a line is, on that grid. Its ends and corners are round.",
    `    pub const LINE: f32 = ${float(LINE)};`,
    "",
    "    /// Every icon.",
    "    #[rustfmt::skip]",
    `    pub const ALL: [Icon; ${icons.length}] = [`,
    ...icons.map(({ name }) => `        Icon::${capital(name)},`),
    "    ];",
    "",
    "    /// The points of each line. A line is open: it is drawn, and never filled.",
    "    #[must_use]",
    "    #[rustfmt::skip]",
    "    pub const fn lines(self) -> &'static [&'static [[f32; 2]]] {",
    "        match self {",
    ...icons.flatMap((icon) => [
      `            Icon::${capital(icon.name)} => &[`,
      ...linesOf(icon, (x, y) => `[${x}, ${y}]`, "                &"),
      "            ],",
    ]),
    "        }",
    "    }",
    "}",
    "",
  ]
}

export function write(input: GenerateInput): GeneratedFile[] {
  const icons = readIcons(join(input.root, "design"))
  return [
    { path: "web/svelte/src/tokens/icons.ts", content: web(icons).join("\n") },
    { path: "flutter/pickman/lib/src/tokens/icons.dart", content: dart(icons).join("\n") },
    { path: "rust/crates/tokens/src/icons.rs", content: rust(icons).join("\n") },
  ]
}
