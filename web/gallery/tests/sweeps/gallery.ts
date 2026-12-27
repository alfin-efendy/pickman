// The gallery for the pictures and the sweeps: every example that it holds, found by itself.

import { bundle } from "../runner/bundle"
import type { Exhibit } from "./alone"
import { onServer } from "./on-server"
import type { Render } from "./render"

export type Gallery = {
  examples: Exhibit[]
  /** The list of the pages and the frame of each, which no picture shows. */
  around: Exhibit[]
  render: Render
}

export async function openGallery(): Promise<Gallery> {
  const [built, { examples, around, render }] = await Promise.all([
    bundle("tests/sweeps/page.ts"),
    onServer<typeof import("./server")>("tests/sweeps/server.ts"),
  ])
  const exhibit = ({ contract, component, ...one }: (typeof examples)[number]): Exhibit => ({
    ...one,
    asked: { bundle: built, contract, component },
  })
  return { examples: examples.map(exhibit), around: around.map(exhibit), render }
}
