// One page of documentation for each component, from its contract and from the first example of its
// page in each gallery. Every package holds every page, also that of a component it does not have yet,
// so a copy never differs from the page in docs/components/.

import { join } from "node:path"

import { componentNamed } from "../../contracts/names"
import { readContracts } from "../../contracts/read"
import { pageOf } from "../docs/page"
import type { GenerateInput, GeneratedFile } from "../types"

const FOLDERS = ["docs/components", "web/svelte/docs", "flutter/pickman/docs", "rust/crates/egui/docs"]

export function write(input: GenerateInput): GeneratedFile[] {
  const pages = readContracts(join(input.root, "design")).map((contract) => ({
    file: `${componentNamed(contract.name)!.file}.md`,
    content: pageOf(contract, input.root),
  }))
  return FOLDERS.flatMap((folder) =>
    pages.map(({ file, content }) => ({ path: `${folder}/${file}`, content })),
  )
}
