// The documentation page of one component. Every page has the same sections in the same order, and
// one that a contract has nothing for says so.
//
// Only the example of a platform depends on whether its code stands. So branches that build the
// platforms side by side change different lines of a page.

import { componentNamed } from "../../contracts/names"
import { PLATFORMS, type Contract } from "../../contracts/types"
import { GENERATED_BY } from "../types"
import { exampleOf, LANGUAGES } from "./examples"
import { motionOf } from "./motion"
import { optionsOf } from "./options"
import { partsOf } from "./parts"
import { statesOf } from "./states"
import { blocks, bullets, PLATFORM_NAMES, prose } from "./text"

const titleOf = (component: string) => componentNamed(component)?.title ?? component

const use = ({ use: what, insteadOf = {} }: Contract) =>
  blocks(
    prose(what),
    bullets(Object.entries(insteadOf).map(([other, when]) => `Take ${titleOf(other)} when ${prose(when)}.`)),
  )

const differences = ({ differences: said = {} }: Contract) =>
  bullets(
    PLATFORMS.flatMap((platform) =>
      (said[platform] ?? []).map((text) => `**${PLATFORM_NAMES[platform]}**: ${prose(text)}`),
    ),
  ) || "None, apart from what the tables above say about single platforms."

const wording = ({ wording: rules = [] }: Contract) =>
  bullets(rules.map(prose)) || "It has no rules for its texts."

/** The page as Markdown. `root` is the repository whose galleries hold the examples. */
export function pageOf(contract: Contract, root: string): string {
  return `${blocks(
    `<!-- ${GENERATED_BY} -->`,
    `# ${titleOf(contract.name)}`,
    "## Use and alternatives",
    use(contract),
    "## Example",
    ...PLATFORMS.flatMap((platform) => [
      `### ${LANGUAGES[platform].name}`,
      exampleOf(contract, platform, root),
    ]),
    "## Parts",
    partsOf(contract),
    "## Options",
    optionsOf(contract),
    "## States and keys",
    statesOf(contract),
    "## Motion",
    motionOf(contract),
    "## Differences between platforms",
    differences(contract),
    "## Wording",
    wording(contract),
  )}\n`
}
