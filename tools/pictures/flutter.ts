// The pictures of the Flutter gallery. Flutter draws without a window only in its tests, so
// flutter/gallery/test/sweeps/make_pictures.dart makes them, and this file starts it.

import { existsSync } from "node:fs"
import { join } from "node:path"

import { executable, missingReason } from "../check/tool"

const ROOT = join(import.meta.dir, "..", "..")
const GALLERY = join(ROOT, "flutter", "gallery")

/** Makes the pictures of these pages, or of every page when there are none. */
export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  const command = ["flutter", "test", "--reporter", "failures-only", "test/sweeps/make_pictures.dart"]
  const [tool, ...args] = command as [string, ...string[]]
  let ran: Bun.Subprocess
  try {
    ran = Bun.spawn([executable(tool), ...args], {
      cwd: GALLERY,
      env: {
        ...process.env,
        PICTURES_FOLDER: folder,
        PICTURES_SCALE: String(scale),
        PICTURES_PAGES: pages.join(","),
      },
      stdio: ["ignore", "inherit", "inherit"],
    })
  } catch (error) {
    // Bun refuses to start what it cannot find.
    if (!existsSync(GALLERY)) throw error
    const versions = (await Bun.file(join(ROOT, "versions.json")).json()) as { flutter: string }
    // Without the caught error: `bun run compare` shows the last error that this process prints, and Bun
    // would print the cause after this one.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(missingReason("Flutter", versions.flutter))
  }
  const code = await ran.exited
  if (code !== 0) throw new Error(`\`${command.join(" ")}\` ended with ${code}`)
}
