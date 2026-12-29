// The gallery of egui: a window of its own, built and started by `cargo run`. The program in
// rust/gallery/src/main.rs reads the page and the choices, and refuses what it does not know.

import { join } from "node:path"

import { missingReason } from "../check/tool"
import type { Choices } from "./index"

const ROOT = join(import.meta.dir, "..", "..")

export async function open(page: string | undefined, choices: Choices): Promise<number> {
  const args = [
    ...(page === undefined ? [] : [page]),
    ...Object.entries(choices).flatMap(([choice, value]) => [`--${choice}`, value]),
  ]
  let running: Bun.Subprocess
  try {
    running = Bun.spawn(["cargo", "run", "--package", "pickman-gallery", "--", ...args], {
      cwd: join(ROOT, "rust"),
      stdio: ["inherit", "inherit", "inherit"],
    })
  } catch {
    // Bun refuses to start what it cannot find.
    const versions = (await Bun.file(join(ROOT, "versions.json")).json()) as { rust: string }
    console.error(missingReason("cargo", versions.rust))
    return 1
  }
  return await running.exited
}
