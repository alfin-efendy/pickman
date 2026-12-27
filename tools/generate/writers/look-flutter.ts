// Writes what the contracts give to Flutter: the look and the options of each built component, the
// list that the package exports, and the functions with which the gallery mounts them.

import { join } from "node:path"

import { readDesign } from "../../contracts/read"
import { sections } from "../../contracts/sections"
import { isBuilt, type Contract } from "../../contracts/types"
import { folderOf } from "../look/flutter/dart"
import { lookOf } from "../look/flutter/look"
import { classesOf, listed, mountOf, pagesOf, SHARED } from "../look/flutter/mounts"
import { typesOf, type Types } from "../look/flutter/types"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

const LIBRARY = "flutter/pickman/lib/src"

/** What leaves the package: the component, and those names of its look file that start with Pm. */
function exportsOf(contract: Contract, types: Types): string {
  const folder = folderOf(contract.name)
  const shown = (file: string, names: string[]) =>
    names.length === 0 ? [] : [`export '${folder}/${file}' show ${names.join(", ")};`]
  return [...shown(`${folder}.dart`, classesOf(contract)), ...shown("look.g.dart", types.names)].join("\n")
}

export function write(input: GenerateInput): GeneratedFile[] {
  const { contracts, galleries, refusals } = readDesign(join(input.root, "design"), input.tokens)
  // The rule for the contracts has stopped the run before. This stands for a caller without it.
  if (refusals.length > 0)
    throw new Error(refusals.map(({ place, reason }) => `${place}: ${reason}`).join("\n"))

  const built = contracts.filter((contract) => isBuilt(contract, "flutter"))
  const types = new Map(built.map((contract) => [contract.name, typesOf(contract)]))
  const typesFor = (contract: Contract) => types.get(contract.name)!
  const list = (render: (contract: Contract) => string, comment?: (words: string) => string) =>
    sections("flutter", render, { contracts, ...(comment && { comment }) })

  const exported = [
    `// ${GENERATED_BY}`,
    "",
    "/// The components of the kit that are built, with the types of their options.",
    "library;",
    "",
    list((contract) => exportsOf(contract, typesFor(contract))),
    "",
  ]
  const mounts = [
    `// ${GENERATED_BY}`,
    "",
    "/// Every built component, mounted from the options of a case, with its fixtures and its first",
    "/// example. A component that leaves out an option of its contract does not compile here.",
    "library;",
    "",
    "import 'package:flutter/widgets.dart';",
    "import 'package:pickman/pickman.dart';",
    "",
    list((contract) => pagesOf(contract, galleries.get(contract.name))),
    "",
    SHARED,
    "",
    list((contract) => mountOf(typesFor(contract))),
    "",
    "/// Every built component, by the name of its files.",
    "const Map<String, MountedComponent> mountedComponents = {",
    list(
      (contract) => listed(typesFor(contract), galleries.get(contract.name)),
      (words) => `  // ${words}`,
    ),
    "};",
    "",
  ]
  return [
    ...built.map((contract) => ({
      path: `${LIBRARY}/${folderOf(contract.name)}/look.g.dart`,
      content: lookOf(typesFor(contract)),
    })),
    { path: `${LIBRARY}/components.g.dart`, content: exported.join("\n") },
    { path: "flutter/gallery/lib/mounts.g.dart", content: mounts.join("\n") },
  ]
}
