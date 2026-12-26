// The name of an option, of a part or of a value becomes a name in three languages, so it may be a
// reserved word in none of those where it exists.

import { listed, type Report } from "./options"
import { type Path } from "./schema"
import { platformsOf, type Contract, type Options, type Platform } from "./types"

/** Words that a name cannot be, also those that only a module or an async function reserves. */
const JAVASCRIPT = `
  arguments await break case catch class const continue debugger default delete do else enum eval
  export extends false finally for function if implements import in instanceof interface let new
  null package private protected public return static super switch this throw true try typeof var
  void while with yield`

const DART = `
  assert await break case catch class const continue default do else enum extends false final
  finally for if in is new null rethrow return super switch this throw true try var void while with
  yield`

/** Edition 2024, with the words that Rust keeps for later. */
const RUST = `
  abstract as async await become box break const continue crate do dyn else enum extern false final
  fn for gen if impl in let loop macro match mod move mut override priv pub ref return self Self
  static struct super trait true try type typeof unsafe unsized use virtual where while yield`

const LANGUAGES: Record<Platform, { name: string; words: Set<string> }> = {
  web: { name: "JavaScript", words: new Set(JAVASCRIPT.trim().split(/\s+/)) },
  flutter: { name: "Dart", words: new Set(DART.trim().split(/\s+/)) },
  egui: { name: "Rust", words: new Set(RUST.trim().split(/\s+/)) },
}

export function checkNames(contract: Contract, report: Report): void {
  const name = (word: string, platforms: Platform[], path: Path) => {
    const languages = platforms.map((platform) => LANGUAGES[platform]).filter(({ words }) => words.has(word))
    if (languages.length === 0) return
    const names = listed(languages.map((language) => language.name)).replace(/, ([^,]*)$/, " and $1")
    report(path, `${word} is a reserved word in ${names}`)
  }

  const options = (given: Options, platforms: Platform[], path: Path) => {
    for (const [key, option] of Object.entries(given)) {
      const here = [...path, key]
      const there = platforms.filter((platform) => option.only?.includes(platform) ?? true)
      name(key, there, here)
      option.values?.forEach((value, index) => name(value, there, [...here, "values", index]))
      if (typeof option.entries === "object")
        for (const [kind, fields] of Object.entries(option.entries)) {
          name(kind, there, [...here, "entries", kind])
          options(fields, there, [...here, "entries", kind])
        }
      if (option.fields) options(option.fields, there, [...here, "fields"])
    }
  }

  const everywhere = platformsOf(contract)
  options(contract.options, everywhere, ["options"])
  for (const part of Object.keys(contract.parts)) name(part, everywhere, ["parts", part])
}
