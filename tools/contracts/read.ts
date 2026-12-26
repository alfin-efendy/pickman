// The kit's own reader of design/components/ and design/gallery/. A contract goes in, and a typed
// contract or the list of what is wrong with it comes out. It uses no npm package.
//
// The checks come in this order, and each needs the one before it: the schema, then every name,
// then what can be read on what it stands on.

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { DESIGN_ROOT, readTokens, type Token } from "../generate/tokens"
import type { Refusal } from "../generate/types"
import { checkContrast } from "./contrast"
import { componentNamed, COMPONENTS } from "./names"
import { listed, type Report } from "./options"
import { checkReferences, checkScene, type PartsOf } from "./references"
import { checkNames } from "./reserved"
import { formatPath, isObject, validate, type Path, type Schema } from "./schema"
import { PLATFORMS, platformsOf, type Contract, type Example, type Gallery } from "./types"

export type ReadOptions = {
  /** How a refusal names the file. */
  place?: string
  /** The folder with tokens/, components/ and component.schema.json. Missing: that of the repository. */
  designRoot?: string
  /** The tokens, when they are read already. */
  tokens?: Map<string, Token>
}

/** What a reader needs besides the file itself. */
type Context = { designRoot: string; schema: Schema; tokens: Map<string, Token>; partsOf: PartsOf }

const load = (path: string): unknown => JSON.parse(readFileSync(path, "utf8")) as unknown

function contextOf(options: ReadOptions): Context {
  const designRoot = options.designRoot ?? DESIGN_ROOT
  return {
    designRoot,
    schema: load(join(designRoot, "component.schema.json")) as Schema,
    tokens: options.tokens ?? readTokens(designRoot),
    partsOf: (component) => {
      const path = join(designRoot, "components", `${componentNamed(component)?.file}.json`)
      if (!existsSync(path)) return undefined
      try {
        const contract = load(path)
        return isObject(contract) && isObject(contract["parts"]) ? Object.keys(contract["parts"]) : []
      } catch {
        // A file that is no JSON is refused under its own name.
        return []
      }
    },
  }
}

/** Collects refusals of one file. The path inside the file stands behind its name. */
function refusing(place: string): { refusals: Refusal[]; report: Report } {
  const refusals: Refusal[] = []
  return {
    refusals,
    report: (path, reason) =>
      refusals.push({ place: path.length === 0 ? place : `${place} at ${formatPath(path)}`, reason }),
  }
}

export type ContractReading = { contract?: Contract; refusals: Refusal[] }

function contractIn(raw: unknown, place: string, context: Context): ContractReading {
  const { refusals, report } = refusing(place)
  for (const fault of validate(context.schema, raw)) report(fault.path, fault.reason)
  if (refusals.length > 0) return { refusals }

  const contract = raw as Contract
  checkReferences(contract, context.tokens, context.partsOf, report)
  const known = refusals.length === 0
  checkNames(contract, report)
  // A colour that does not exist cannot be measured.
  if (known) checkContrast(contract, context.tokens, report)
  return refusals.length > 0 ? { refusals } : { contract, refusals }
}

/**
 * One contract, typed, or every reason why it is refused. It need not be one of the 26: this is
 * also how a test reads a contract of its own, such as tools/contracts/test/every-form.json.
 */
export function readContract(raw: unknown, options: ReadOptions = {}): ContractReading {
  return contractIn(raw, options.place ?? "the contract", contextOf(options))
}

const EXAMPLE_NAME = "^[a-z0-9]+(-[a-z0-9]+)*$"

/** The form of a gallery file. What a case has too comes from the schema of the contracts. */
const gallerySchema = (contracts: Schema): Schema => ({
  $defs: (contracts as { $defs: unknown }).$defs,
  type: "object",
  additionalProperties: false,
  required: ["examples"],
  properties: {
    examples: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: {
          name: { type: "string", pattern: EXAMPLE_NAME },
          with: { $ref: "#/$defs/case/properties/with" },
          fixture: { $ref: "#/$defs/case/properties/fixture" },
          do: { $ref: "#/$defs/case/properties/do" },
          window: { $ref: "#/$defs/case/properties/window" },
          textScale: { $ref: "#/$defs/case/properties/textScale" },
          moves: { type: "boolean" },
          only: { $ref: "#/$defs/only" },
        },
      },
    },
  },
})

export type GalleryReading = { gallery?: Gallery; refusals: Refusal[] }

/** The contract is missing when it was refused itself. Then only the form of the file is checked. */
function galleryIn(
  raw: unknown,
  contract: Contract | undefined,
  place: string,
  context: Context,
): GalleryReading {
  const { refusals, report: plain } = refusing(place)
  /** An example is named by its name, where it has one that can be read. */
  const report: Report = (path, reason) => {
    const [first, index, ...rest] = path as [string, number, ...Path]
    const example = first === "examples" ? (raw as { examples: unknown[] }).examples[index] : undefined
    const name = isObject(example) ? example["name"] : undefined
    if (typeof name !== "string" || !new RegExp(EXAMPLE_NAME).test(name)) return plain(path, reason)
    const named = `${place}, example "${name}"`
    refusals.push({ place: rest.length === 0 ? named : `${named} at ${formatPath(rest)}`, reason })
  }

  for (const fault of validate(gallerySchema(context.schema), raw)) report(fault.path, fault.reason)
  if (refusals.length > 0) return { refusals }

  const gallery = raw as Gallery
  const platformsFor = (example: Example) =>
    example.only ?? (contract ? platformsOf(contract) : [...PLATFORMS])
  gallery.examples.forEach((example, index) => {
    const path: Path = ["examples", index]
    if (contract) checkScene(example, contract, context.partsOf, path, platformsFor(example), report)
    const twice = platformsFor(example).filter((platform) =>
      gallery.examples
        .slice(0, index)
        .some((other) => other.name === example.name && platformsFor(other).includes(platform)),
    )
    if (twice.length > 0) report(path, `an earlier example has the same name on ${listed(twice)}`)
  })
  return refusals.length > 0 ? { refusals } : { gallery, refusals }
}

/** The examples of one component, typed, or every reason why they are refused. */
export function readGallery(raw: unknown, contract: Contract, options: ReadOptions = {}): GalleryReading {
  return galleryIn(raw, contract, options.place ?? "the gallery file", contextOf(options))
}

/** The names of the JSON files in a folder of design/, without their ending. */
const filesIn = (designRoot: string, folder: string): string[] =>
  existsSync(join(designRoot, folder))
    ? readdirSync(join(designRoot, folder))
        .filter((file) => file.endsWith(".json"))
        .map((file) => file.slice(0, -".json".length))
        .sort()
    : []

/** One file of design/ as JSON, or the reason why it is none. */
function parse(path: string, place: string): { raw?: unknown; refusals: Refusal[] } {
  try {
    return { raw: load(path), refusals: [] }
  } catch (error) {
    return { refusals: [{ place, reason: `is no JSON: ${error instanceof Error ? error.message : error}` }] }
  }
}

function contractsIn(context: Context): { contracts: Map<string, Contract>; refusals: Refusal[] } {
  const contracts = new Map<string, Contract>()
  const refusals: Refusal[] = []
  for (const file of filesIn(context.designRoot, "components")) {
    const place = `design/components/${file}.json`
    const parsed = parse(join(context.designRoot, "components", `${file}.json`), place)
    refusals.push(...parsed.refusals)
    if (parsed.refusals.length > 0) continue

    const read = contractIn(parsed.raw, place, context)
    refusals.push(...read.refusals)
    if (!read.contract) continue

    const { name } = read.contract
    const component = componentNamed(name)
    if (!component)
      refusals.push({
        place: `${place} at name`,
        reason: `there is no component ${name}; the components are ${listed(COMPONENTS.map((one) => one.name))}`,
      })
    else if (component.file !== file)
      refusals.push({
        place: `${place} at name`,
        reason: `the contract of ${name} stands in ${component.file}.json`,
      })
    else contracts.set(file, read.contract)
  }
  return { contracts, refusals }
}

export type Design = {
  /** Every contract that is not refused, in the order of the names. */
  contracts: Contract[]
  /** The examples of each component, by the name in its contract. */
  galleries: Map<string, Gallery>
  /** Everything that is wrong in design/components/ and design/gallery/. */
  refusals: Refusal[]
}

const inOrder = (contracts: Iterable<Contract>): Contract[] => {
  const place = (contract: Contract) => COMPONENTS.findIndex((component) => component.name === contract.name)
  return [...contracts].sort((a, b) => place(a) - place(b))
}

/** Every contract and every gallery file, with whatever is wrong in them. It throws nothing for that. */
export function readDesign(designRoot: string = DESIGN_ROOT, tokens?: Map<string, Token>): Design {
  const components = filesIn(designRoot, "components")
  const pages = filesIn(designRoot, "gallery")
  const galleries = new Map<string, Gallery>()
  if (components.length + pages.length === 0) return { contracts: [], galleries, refusals: [] }

  const context = contextOf({ designRoot, ...(tokens && { tokens }) })
  const { contracts, refusals } = contractsIn(context)
  for (const file of pages) {
    const place = `design/gallery/${file}.json`
    if (!components.includes(file)) {
      refusals.push({
        place,
        reason: `there is no contract design/components/${file}.json for these examples`,
      })
      continue
    }
    const parsed = parse(join(designRoot, "gallery", `${file}.json`), place)
    refusals.push(...parsed.refusals)
    if (parsed.refusals.length > 0) continue
    const contract = contracts.get(file)
    const read = galleryIn(parsed.raw, contract, place, context)
    refusals.push(...read.refusals)
    if (contract && read.gallery) galleries.set(contract.name, read.gallery)
  }
  return { contracts: inOrder(contracts.values()), galleries, refusals }
}

/**
 * Every contract of design/components/, checked and typed, in the order of the names. It throws
 * when one of them is refused. A writer of the generator never sees that, because the rule
 * tools/generate/rules/contracts-hold.ts has stopped the run before.
 */
export function readContracts(designRoot: string = DESIGN_ROOT): Contract[] {
  if (filesIn(designRoot, "components").length === 0) return []
  const { contracts, refusals } = contractsIn(contextOf({ designRoot }))
  if (refusals.length > 0)
    throw new Error(refusals.map(({ place, reason }) => `${place}: ${reason}`).join("\n"))
  return inOrder(contracts.values())
}
