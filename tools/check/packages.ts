// The Flutter packages of the repository: every folder below flutter/ that holds a pubspec.yaml.
// They are found by their folder, so a package of a later ticket is checked without a list.

import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

export function flutterPackages(root: string): string[] {
  const where = join(root, "flutter")
  if (!existsSync(where)) return []
  return readdirSync(where, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(where, entry.name, "pubspec.yaml")))
    .map((entry) => `flutter/${entry.name}`)
    .sort()
}
