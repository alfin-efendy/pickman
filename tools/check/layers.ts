// The three layers of the kit and the components in the last of them, the same on every platform.
// A check of a platform reads its imports; here stands what they may not do: point from an earlier
// layer to a later one, or lead from a component back to itself.

import type { Failure } from "./types"

/** Values and behaviour are one unit each; every component is a unit of its own. */
export type Unit = { layer: "values" | "behaviour" } | { layer: "components"; component: string }

/** One import, as it is written at a line of a file, from one unit to another. */
export type Import = { file: string; line: number; written: string; from: Unit; to: Unit }

/** A component is `cut-text` in its contract, and `cut_text` or `CutText` where a language asks for it. */
const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replaceAll("_", "-")
    .toLowerCase()

/**
 * The unit a file or a folder belongs to, by its path inside the sources of a package. The folder
 * `theme` is one component; in `shared` each file or folder is one, such as `shared/cut-text`. A file
 * beside the folders, such as the list of all components, is a unit of its own name.
 */
export function unitOf(path: string[]): Unit {
  const names = path.map((name) => kebab(name.split(".", 1)[0] as string))
  const [first = "index", second = "index"] = names
  if (first === "tokens") return { layer: "values" }
  if (first === "behavior") return { layer: "behaviour" }
  // A folder that is named itself, or its index, is the folder's own list.
  const inside = second !== "index" && second !== first
  if (first === "shared" && inside) return { layer: "components", component: `shared/${second}` }
  if (first === "components" && inside) return unitOf(names.slice(1))
  return { layer: "components", component: first }
}

const ORDER = ["values", "behaviour", "components"] as const

/** Why one unit may not use another, or undefined when it may. */
export function against(from: Unit, to: Unit): string | undefined {
  if (ORDER.indexOf(from.layer) >= ORDER.indexOf(to.layer)) return undefined
  return `${from.layer} must not depend on ${to.layer === "components" ? "a component" : to.layer}`
}

/** Every import from an earlier layer to a later one. */
export function wrongWay(imports: Import[]): Failure[] {
  return imports.flatMap(({ file, line, written, from, to }) => {
    const reason = against(from, to)
    return reason === undefined
      ? []
      : [{ place: `${file}:${line}`, reason: `imports \`${written}\`: ${reason}` }]
  })
}

/** The shortest way along the imports from a component back to itself, without its end. */
function circleFrom(start: string, uses: Map<string, Map<string, Import>>): string[] | undefined {
  const cameFrom = new Map<string, string>()
  const next = [start]
  for (const at of next) {
    for (const to of uses.get(at)?.keys() ?? []) {
      if (to === start) {
        const way = [at]
        while (way[0] !== start) way.unshift(cameFrom.get(way[0] as string) as string)
        return way
      }
      if (cameFrom.has(to)) continue
      cameFrom.set(to, at)
      next.push(to)
    }
  }
  return undefined
}

/** The circles of components. Every component that stands in one is named in at least one failure. */
export function circles(imports: Import[]): Failure[] {
  const uses = new Map<string, Map<string, Import>>()
  for (const entry of imports) {
    const { from, to } = entry
    if (from.layer !== "components" || to.layer !== "components" || from.component === to.component) continue
    const known = uses.get(from.component) ?? new Map<string, Import>()
    if (!known.has(to.component)) uses.set(from.component, known.set(to.component, entry))
  }
  const failures: Failure[] = []
  const named = new Set<string>()
  for (const component of [...uses.keys()].sort()) {
    if (named.has(component)) continue
    const way = circleFrom(component, uses)
    if (way === undefined) continue
    for (const name of way) named.add(name)
    const steps = way.map((name, index) => {
      const to = way[(index + 1) % way.length] as string
      return uses.get(name)?.get(to) as Import
    })
    const where = steps.map(({ file, line, written }) => `${file}:${line} imports \`${written}\``)
    failures.push({
      place: `${steps[0]?.file}:${steps[0]?.line}`,
      reason: `a circle of components: ${[...way, component].join(" → ")} (${where.join(", ")})`,
    })
  }
  return failures
}
