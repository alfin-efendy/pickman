// The pictures of the egui gallery. They come from its test binary, because the steps of an example are
// those of the runner of the cases: the ignored test `make` in rust/gallery/tests/it/pictures.rs.

import { join, resolve } from "node:path"

import { missingReason } from "../check/tool"

const ROOT = join(import.meta.dir, "..", "..")

export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  const test = ["--package", "pickman-gallery", "--test", "it", "pictures::make"]
  let running: Bun.Subprocess
  try {
    running = Bun.spawn(["cargo", "test", ...test, "--", "--exact", "--ignored"], {
      cwd: join(ROOT, "rust"),
      env: { ...process.env, PICKMAN_PICTURES: JSON.stringify({ pages, folder: resolve(folder), scale }) },
      stdio: ["ignore", "inherit", "inherit"],
    })
  } catch {
    // Bun refuses to start what it cannot find.
    const versions = (await Bun.file(join(ROOT, "versions.json")).json()) as { rust: string }
    throw new Error(missingReason("cargo", versions.rust))
  }
  const code = await running.exited
  if (code !== 0) throw new Error(`the gallery of egui ended with ${code}`)
}
