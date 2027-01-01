// The gallery for the pictures and the sweeps: every example that it holds, found by itself.

import { bundle, type Which } from "../runner/bundle"
import type { Exhibit } from "./alone"
import { onServer } from "./on-server"
import type { Server } from "./plain"
import type { Render } from "./render"

export type Gallery = {
  examples: Exhibit[]
  /** The list of the pages and the frame of each, which no picture shows. */
  around: Exhibit[]
  render: Render
  /** The same gallery with the oldest Svelte. It is built when somebody first asks for it. */
  oldest: () => Promise<Server>
}

const theServer = (which: Which) => onServer<typeof import("./server")>("tests/sweeps/server.ts", which)

async function withTheOldest(): Promise<Server> {
  const [built, { render }] = await Promise.all([
    bundle("tests/sweeps/page.ts", "oldest"),
    theServer("oldest"),
  ])
  return { bundle: built, render }
}

export async function openGallery(): Promise<Gallery> {
  const [built, { examples, around, render }] = await Promise.all([
    bundle("tests/sweeps/page.ts"),
    theServer("newest"),
  ])
  const exhibit = ({ contract, component, ...one }: (typeof examples)[number]): Exhibit => ({
    ...one,
    asked: { bundle: built, contract, component },
  })
  let oldest: Promise<Server> | undefined
  return {
    examples: examples.map(exhibit),
    around: around.map(exhibit),
    render,
    oldest: () => (oldest ??= withTheOldest()),
  }
}
