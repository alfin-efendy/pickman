// The first example of a component as a person wrote it in each gallery. The file holds more than the
// page shows: the example stands between two marks, a comment before it and one behind it.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { componentNamed } from "../../contracts/names"
import { isBuilt, type Contract, type Platform } from "../../contracts/types"
import { importOf, isCalled } from "../look/svelte/every-option"
import { blocks, code, prose } from "./text"

type Language = {
  name: string
  /** How a code block of Markdown calls it. */
  fence: string
  comment: (words: string) => string
  /** The file with the example, from the root of the repository. */
  file: (component: string) => string
  /** The line that gives an application the component, and what has to stand around it. */
  use: (contract: Contract) => string
}

/** A component that an application calls, such as Toast, has a place of its own that stands in the theme. */
const placed = (contract: Contract, place: string) => (isCalled(contract) ? `put ${code(place)}` : "use it")

const slashes = (words: string) => `// ${words}`

export const LANGUAGES: Record<Platform, Language> = {
  web: {
    name: "Svelte",
    fence: "svelte",
    comment: (words) => `<!-- ${words} -->`,
    file: (component) => `web/gallery/src/components/${component}/example.svelte`,
    use: (contract) =>
      `${code(importOf(contract))} and ${placed(contract, `<${contract.name}er>`)} inside the ${code("<Theme>")} ` +
      `of ${code("@pickman/svelte/theme")}, which stands once at the root of the application. ` +
      `${code('import "@pickman/svelte/fonts.css"')} beside it brings the fonts of the kit`,
  },
  flutter: {
    name: "Dart",
    fence: "dart",
    comment: slashes,
    file: (component) => `flutter/gallery/lib/components/${component.replaceAll("-", "_")}/example.dart`,
    use: (contract) =>
      `${code("import 'package:pickman/pickman.dart';")} and ${placed(contract, `Pm${contract.name}er`)} ` +
      `inside ${code("PmTheme")}, which stands once around the application`,
  },
  egui: {
    name: "Rust",
    fence: "rust",
    comment: slashes,
    file: (component) => `rust/gallery/src/components/${component.replaceAll("-", "_")}/example.rs`,
    use: (contract) => {
      const { name } = contract
      const names = isCalled(contract) ? `{${name}, ${name}er}` : name
      return (
        `${code(`use pickman_egui::${names};`)} and use it in a context of egui that has the ${code("Theme")} ` +
        `of the application, given with ${code("Theme::default().apply(ctx)")}`
      )
    },
  },
}

/** What stands between the marks, without the indentation that all of its lines share. */
function between(text: string, { comment }: Language, path: string): string {
  const lines = text.split("\n")
  const mark = (words: string, from: number) => {
    const found = lines.findIndex((line, index) => index >= from && line.trim() === comment(words))
    if (found < 0) throw new Error(`${path} has no line "${comment(words)}"`)
    return found
  }
  const start = mark("example", 0) + 1
  const inside = lines.slice(start, mark("end of example", start))
  const written = inside.filter((line) => line.trim())
  if (written.length === 0) throw new Error(`${path} has nothing between its two marks`)
  const shared = Math.min(...written.map((line) => line.search(/\S/)))
  return inside.map((line) => line.slice(shared).trimEnd()).join("\n")
}

/** What stands below the heading of one language. It is all that a page says about what is built. */
export function exampleOf(contract: Contract, platform: Platform, root: string): string {
  if (!isBuilt(contract, platform)) return prose(String(contract.platforms[platform]))
  const language = LANGUAGES[platform]
  const component = componentNamed(contract.name)!.file
  const path = language.file(component)
  // The options and the look of a component are generated before anybody can write its example.
  if (!existsSync(join(root, path))) return `Its example is missing: ${code(path)}.`
  const example = between(readFileSync(join(root, path), "utf8"), language, path)
  return blocks(`Write ${language.use(contract)}.`, `\`\`\`${language.fence}\n${example}\n\`\`\``)
}
