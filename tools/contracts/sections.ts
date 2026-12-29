// A generated list with one section for each of the 26 names, whether the component is there or
// not. A ticket that turns on a component changes the lines between its own two marks, so git
// merges two such tickets, and a new contract changes no list.

import { COMPONENTS } from "./names"
import { readContracts } from "./read"
import { isBuilt, type Contract, type Platform } from "./types"

export type SectionsOptions = {
  /** The contracts to take instead of those of design/components/. */
  contracts?: Contract[]
  /** The words as a comment of the language, with any indentation. Missing: `// words`. */
  comment?: (words: string) => string
}

/**
 * The list as text, without a line end after its last line. `render` gives the lines of one
 * component whose code stands on that platform.
 */
export function sections(
  platform: Platform,
  render: (contract: Contract) => string,
  options: SectionsOptions = {},
): string {
  const contracts = options.contracts ?? readContracts()
  const comment = options.comment ?? ((words: string) => `// ${words}`)
  return COMPONENTS.map(({ name, title }) => {
    const contract = contracts.find((one) => one.name === name)
    const inside =
      contract && isBuilt(contract, platform) ? render(contract).replace(/\n$/, "") : comment("not built yet")
    return [comment(title), inside, comment(`end of ${title}`)].join("\n")
  }).join("\n\n")
}
