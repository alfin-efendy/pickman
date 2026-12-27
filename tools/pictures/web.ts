// The pictures of the web gallery. Chromium draws each example alone in its window: the gallery does it,
// in web/gallery/tests/sweeps/make-pictures.ts, and this file starts it.

import { join } from "node:path"

import { BUN } from "../check/tool"

const ROOT = join(import.meta.dir, "..", "..")
const SCRIPT = "web/gallery/tests/sweeps/make-pictures.ts"

/** Makes the pictures of these pages, or of every page when there are none. */
export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  const ran = Bun.spawn([BUN, SCRIPT, folder, String(scale), ...pages], {
    cwd: ROOT,
    stdio: ["ignore", "inherit", "inherit"],
  })
  const code = await ran.exited
  if (code !== 0) throw new Error(`\`bun ${SCRIPT}\` ended with ${code}`)
}
