// How each language takes the contents of a component, and the texts that Svelte takes as components of
// their own. The functions that make the types say it, so a page cannot say something else than they do.

import { fieldsOf } from "../../contracts/options"
import { platformsOf, type Contract, type Option, type Platform } from "../../contracts/types"
import { modelOf, type Model } from "../look/egui/model"
import { typeOf, typesOf } from "../look/flutter/types"
import { isHere, pieceOf, wayOf } from "../look/svelte/types"
import { LANGUAGES } from "./examples"
import { and, blocks, code, table } from "./text"

/** The options that Svelte takes in another way than as a property: each content, and some texts. */
const apart = (contract: Contract): [string, Option][] =>
  Object.entries(contract.options).filter(([name]) => wayOf(contract, name) !== "property")

function inRust(model: Model, name: string): string {
  const field = model.fields.find((one) => one.name === name)!
  if (field === model.inside) return `the closure given to ${code("show")}`
  if (model.required.includes(field)) return `in ${code(`${model.name}::new(…)`)}`
  return `the method ${code(field.rust)}${field.type.is === "content" ? ", with a closure" : ""}`
}

/** For each language, how it takes an option of a contract. */
const WAYS: Record<Platform, (contract: Contract) => (name: string, option: Option) => string> = {
  web: (contract) => (name) =>
    wayOf(contract, name) === "children"
      ? `between the tags of ${code(`<${contract.name}>`)}`
      : `inside ${code(`<${pieceOf(contract, name)}>`)}`,
  flutter: (contract) => {
    const types = typesOf(contract)
    return (name, option) => `${code(name)}, a ${code(typeOf(name, option, types))}`
  },
  egui: (contract) => {
    const model = modelOf(contract)
    return (name) => inRust(model, name)
  },
}

/** The table of the contents, or nothing for a component that has none of its own. */
export function contentsOf(contract: Contract): string {
  const options = apart(contract)
  if (options.length === 0) return ""
  const ways = platformsOf(contract).map((platform) => {
    const way = WAYS[platform](contract)
    return {
      language: LANGUAGES[platform].name,
      cell: (name: string, option: Option) =>
        (option.only?.includes(platform) ?? true) ? way(name, option) : "not there",
    }
  })
  return blocks(
    "### Contents",
    table(
      ["Option", ...ways.map(({ language }) => language)],
      options.map(([name, option]) => [code(name), ...ways.map(({ cell }) => cell(name, option))]),
    ),
  )
}

/** What a content of the application is, where it is a value: in an entry of a list or in a group. */
const VALUES: Record<Platform, (contract: Contract, name: string, option: Option) => string> = {
  web: () => "a snippet",
  flutter: (contract, name, option) => `a ${code(typeOf(name, option, typesOf(contract)))}`,
  egui: () => "a closure",
}

/** What the table of the options cannot say about the contents. */
export function notesOnContents(contract: Contract): string[] {
  const platforms = platformsOf(contract)
  const names = apart(contract).flatMap(([name, option]) => (isHere(option) ? [code(name)] : []))
  const one = names.length === 1
  const within = new Map(fieldsOf(contract.options).filter(([, { type }]) => type === "content"))
  return [
    ...(names.length > 0 && platforms.includes("web")
      ? [
          `In Svelte, ${and(names)} ${one ? "is no property" : "are no properties"}. ` +
            `The table below Contents says how each language takes ${one ? "it" : "them"}.`,
        ]
      : []),
    ...[...within].map(([name, option]) => {
      const values = platforms.map(
        (platform) => `${VALUES[platform](contract, name, option)} in ${LANGUAGES[platform].name}`,
      )
      return `The field ${code(name)} is ${and(values)}.`
    }),
  ]
}
