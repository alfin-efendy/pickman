// The gallery of Flutter, started by `flutter run`: as a Windows window, or with --device on the
// Android device that is connected. flutter/gallery/lib/main.dart reads the page and the choices from
// the defines, because an application on a phone gets no arguments.

import { join } from "node:path"

import { brokeDownReason, executable, missingReason, start } from "../check/tool"
import type { Choices } from "./index"

const ROOT = join(import.meta.dir, "..", "..")

/** What a choice may say. index.ts looks at the accents. */
const MAY: Record<string, string[]> = { mode: ["system", "light", "dark"], motion: ["system", "reduced"] }

type Device = { id: string; name: string; targetPlatform: string }

export async function open(page: string | undefined, choices: Choices): Promise<number> {
  for (const [choice, may] of Object.entries(MAY)) {
    const value = choices[choice]
    if (value === undefined || may.includes(value)) continue
    console.error(`bun run gallery: ${value} is no ${choice}. The ${choice}s are ${may.join(", ")}.`)
    return 2
  }

  const device = choices["device"] === undefined ? "windows" : await androidDevice(choices["device"])
  if (device === undefined) return 1
  const { mode, accent, motion } = choices
  const defines = Object.entries({ page, mode, accent, motion })
    .filter(([, value]) => value !== undefined)
    .flatMap(([name, value]) => ["--dart-define", `${name}=${value}`])
  let running: Bun.Subprocess
  try {
    running = Bun.spawn([executable("flutter"), "run", "-d", device, ...defines], {
      cwd: join(ROOT, "flutter", "gallery"),
      stdio: ["inherit", "inherit", "inherit"],
    })
  } catch {
    // Bun refuses to start what it cannot find.
    return await withoutFlutter()
  }
  return await running.exited
}

async function withoutFlutter(): Promise<1> {
  const versions = (await Bun.file(join(ROOT, "versions.json")).json()) as { flutter: string }
  console.error(missingReason("Flutter", versions.flutter))
  return 1
}

/**
 * The Android device to open on: the one whose id or name was given, else the only one that is
 * connected. Without an answer it has said why.
 */
async function androidDevice(wanted: string): Promise<string | undefined> {
  const ran = start(["flutter", "devices", "--machine"])
  if (ran.missing) {
    await withoutFlutter()
    return undefined
  }
  let devices: Device[]
  try {
    devices = JSON.parse(ran.out.slice(ran.out.indexOf("["))) as Device[]
  } catch {
    console.error(brokeDownReason("flutter devices --machine", ran))
    return undefined
  }
  const phones = devices.filter(({ targetPlatform }) => targetPlatform.startsWith("android"))
  const named = phones.find(({ id, name }) =>
    [id, name].some((text) => text.toLowerCase() === wanted.toLowerCase()),
  )
  if (named !== undefined) return named.id
  if (phones.length === 1) return phones[0]?.id
  console.error(
    phones.length === 0
      ? "No Android device is connected. Connect one, or start an emulator."
      : `Several Android devices are connected. Give one of them to --device: ${phones.map(({ id, name }) => `${id} (${name})`).join(", ")}.`,
  )
  return undefined
}
