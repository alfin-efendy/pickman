// A platform that stands in for a gallery while `bun run pictures` is proven: it draws one page,
// "trial", with one coloured rectangle for each example. The tests write it into a copy of the
// repository as tools/pictures/<platform>.ts.

export type Color = [red: number, green: number, blue: number]

/** An example with its colour in light and in dark. */
export type Example = { light: Color; dark: Color }

/** The two examples of the page "trial". */
export const TWO = {
  "first-box": { light: [200, 30, 30], dark: [90, 10, 10] },
  "second-box": { light: [30, 30, 200], dark: [10, 10, 90] },
} satisfies Record<string, Example>

/**
 * The source of the platform. `before` runs before anything is drawn and `after` when everything is,
 * both with `pages`, `folder` and `scale` at hand.
 */
export const trialPlatform = (
  examples: Record<string, Example>,
  { before = "", after = "" }: { before?: string; after?: string } = {},
): string => `import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { encode } from "./png"

const EXAMPLES: Record<string, Record<string, number[]>> = ${JSON.stringify(examples)}

export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  void existsSync
  ${before}
  if (pages.length === 0 || pages.includes("trial")) {
    mkdirSync(join(folder, "trial"), { recursive: true })
    for (const [example, modes] of Object.entries(EXAMPLES)) {
      for (const [mode, color] of Object.entries(modes)) {
        const data = new Uint8Array(4 * scale * 2 * scale * 4)
        for (let at = 0; at < data.length; at += 4) data.set([...color, 255], at)
        const picture = encode({ width: 4 * scale, height: 2 * scale, data })
        writeFileSync(join(folder, "trial", \`\${example}.\${mode}.png\`), picture)
      }
    }
  }
  ${after}
}
`
