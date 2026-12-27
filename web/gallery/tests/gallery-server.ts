// The gallery for a browser test, started by the command that a person types, with no browser opened.

import { spawn } from "node:child_process"
import { join } from "node:path"

import { test as base } from "@playwright/test"

/** `bun run` names itself here, also when Playwright runs on the Node of this machine. */
const BUN = process.env["npm_execpath"] ?? "bun"

const ROOT = join(import.meta.dirname, "..", "..", "..")

/** Starts `bun run gallery web` with these words behind it. Gives the address it names, and its end. */
export async function startGallery(...words: string[]): Promise<{ address: URL; stop: () => void }> {
  const running = spawn(BUN, ["tools/gallery/index.ts", "web", ...words], {
    cwd: ROOT,
    env: { ...process.env, BROWSER: "none" },
  })
  const stop = () => void running.kill()
  let said = ""
  const address = await new Promise<string>((resolve, reject) => {
    const hear = (chunk: Buffer) => {
      said += chunk.toString()
      const named = /The gallery of the web: (\S+)/.exec(said)
      if (named) resolve(named[1] as string)
    }
    running.stdout.on("data", hear)
    running.stderr.on("data", hear)
    running.on("exit", (code) => reject(new Error(`the gallery ended with ${code}: ${said}`)))
  }).catch((error: unknown) => {
    stop()
    throw error
  })
  return { address: new URL(address), stop }
}

/** `test` with the origin of a gallery, which the tests of one worker share. */
export const test = base.extend<object, { gallery: string }>({
  gallery: [
    async ({ playwright: _ }, use) => {
      const { address, stop } = await startGallery()
      await use(address.origin)
      stop()
    },
    { scope: "worker" },
  ],
})

export { expect } from "@playwright/test"
