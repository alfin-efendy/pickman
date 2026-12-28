// What an application pulls in, as the tools of its platform list it, and what the kit adds to that.
// A list holds one text for each package: its name, a space and its version.

/**
 * `bun pm ls --all`: `├── name@version`, below a line that names the folder. What lies in a `node_modules`
 * of another package, as the second version of a package does, stands further in, below that one.
 */
export const fromBun = (said: string): string[] => {
  const packages = said.matchAll(/^[│ ]*[├└]── (@?[^@\s]+)@(.+?)\r?$/gmu)
  return [...new Set([...packages].map(([, name, version]) => `${name} ${version}`))]
}

/** `flutter pub deps --json`, below what Flutter may say about itself. Pub takes one version of a package. */
export function fromPub(said: string): string[] {
  type Package = { name: string; version: string; kind: string }
  const { packages } = JSON.parse(said.slice(said.indexOf("{"))) as { packages: Package[] }
  return packages.filter(({ kind }) => kind !== "root").map(({ name, version }) => `${name} ${version}`)
}

/** `cargo tree --prefix none`: `name v1.2.3 (from where) (*)` at every depth, the package itself first. */
export const fromCargo = (said: string): string[] => {
  const [, ...others] = [...said.matchAll(/^(\S+) v(\S+)/gm)].map(([, name, version]) => `${name} ${version}`)
  return [...new Set(others)]
}

export type Comparison = {
  /** What is compared, for the line above the packages. */
  what: string
  without: string[]
  with: string[]
  /** What the kit adds, all of it and nothing else. */
  adds: string[]
}

/** What the list with the kit has more than the one without it, and each thing that is wrong with that. */
export function compare(comparison: Comparison): { added: string[]; wrong: string[] } {
  const less = (some: string[], others: string[]) => some.filter((entry) => !others.includes(entry)).sort()
  const added = less(comparison.with, comparison.without)
  return {
    added,
    wrong: [
      ...less(added, comparison.adds).map((entry) => `the kit also adds ${entry}`),
      ...less(comparison.adds, added).map((entry) => `the kit does not add ${entry}`),
      ...less(comparison.without, comparison.with).map((entry) => `with the kit, ${entry} is gone`),
    ],
  }
}
