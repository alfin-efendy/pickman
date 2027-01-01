// What the modules of one Rust crate use of each other, read from their text. Cargo knows only crates,
// so the circles of components inside pickman-egui are found here. A name is followed through the
// lists that hand it on: `crate::Button` leads to `components/button.rs`, not to `lib.rs`.

import { unitOf } from "./layers"
import type { Import } from "./layers"

/** One file of the crate: its path from the root, its path below src/, and its text. */
export type RustFile = { file: string; module: string; source: string }

type Token = { text: string; line: number }

/** A path in the code: `use a::b as c`, `use a::*` with the name `*`, or `a::b()` without a name. */
type Path = { segments: string[]; name?: string; isPublic?: boolean; file: string; line: number }

type Module = { path: string[]; paths: Path[]; items: Set<string> }

/** What a path leads to: a module, or an item that stands in it. */
type Target = { module: Module; isItem: boolean }

const key = (path: string[]) => path.join("::")

/** The tokens that matter here: names, `::` and single signs. A text becomes one sign. */
function tokensOf(source: string): Token[] {
  const tokens: Token[] = []
  let line = 1
  let at = 0
  const token =
    /\/\/[^\n]*|\/\*|(?:b|c)?r(#*)"[\s\S]*?"\1|[bc]?"(?:\\[\s\S]|[^"\\])*"|b?'(?:\\(?:u\{[^}]*\}|x..|.)|[^\\'\n])'|'\w+|(?:r#)?[A-Za-z_]\w*|::|\s+|[\s\S]/y
  while (at < source.length) {
    token.lastIndex = at
    let text = token.exec(source)?.[0] as string
    if (text === "/*") {
      // A comment may hold a comment.
      const edge = /\/\*|\*\//g
      edge.lastIndex = at + 2
      let depth = 1
      let end = source.length
      while (depth > 0) {
        const next = edge.exec(source)
        if (next === null) break
        depth += next[0] === "/*" ? 1 : -1
        if (depth === 0) end = edge.lastIndex
      }
      text = source.slice(at, end)
    } else if (/^(?:r#)?[A-Za-z_]\w*$|^::$/.test(text)) tokens.push({ text: text.replace(/^r#/, ""), line })
    else if (/["']/.test(text) && !text.startsWith("//")) tokens.push({ text: '"', line })
    else if (text.length === 1 && /\S/.test(text)) tokens.push({ text, line })
    line += text.split("\n").length - 1
    at += text.length
  }
  return tokens
}

const isName = (text: string | undefined) => text !== undefined && /^[A-Za-z_]\w*$/.test(text)

/** `#[test]`, `#[cfg(test)]` and `#[cfg(all(test, …))]`: what follows is there for tests alone. */
const ONLY_IN_TESTS = /^(test|cfg\(test\)|cfg\(all\((?:[^()]*,)?test(?:,.*)?\)\))$/

const DEFINES = new Set(["fn", "struct", "enum", "trait", "type", "const", "static", "union"])

/** The index behind the bracket that closes the one at `index`. */
function behind(tokens: Token[], index: number): number {
  let depth = 0
  for (let next = index; next < tokens.length; next += 1) {
    const text = tokens[next]!.text
    if (["(", "[", "{"].includes(text)) depth += 1
    if ([")", "]", "}"].includes(text)) depth -= 1
    if (depth === 0) return next + 1
  }
  return tokens.length
}

/** The index behind the `>` that closes the `<` at `index`, or behind the `<` when it compares. */
function behindTypes(tokens: Token[], index: number): number {
  const text = (at: number) => tokens[at]?.text
  let depth = 0
  let next = index
  while (next < tokens.length && !/^[;)\]}]$/.test(text(next) as string)) {
    if (text(next) === "<") depth += 1
    // No type holds the `=>` of an arm, and the `>` of `->` closes nothing.
    if (text(next) === "=" && text(next + 1) === ">") break
    if (text(next) === ">" && text(next - 1) !== "-") depth -= 1
    if (depth === 0) return next + 1
    // A brace among types stands behind `<` or a comma; any other opens a body.
    if (text(next) === "{" && !["<", ","].includes(text(next - 1) as string)) break
    next = ["(", "[", "{"].includes(text(next) as string) ? behind(tokens, next) : next + 1
  }
  return index + 1
}

/** The index behind the `|` that closes the parameters of a closure, which open at `index`. */
function behindParameters(tokens: Token[], index: number): number {
  let next = index + 1
  while (next < tokens.length && tokens[next]!.text !== "|") next += 1
  return next + 1
}

/** One step inside an item, over what a comma or a semicolon does not end it. */
function stepInItem(tokens: Token[], index: number): number {
  const text = tokens[index]!.text
  if (text === "<") return behindTypes(tokens, index)
  // Nor do the commas between the parameters of a closure.
  if (text === "|" && ["=", ">", ":", "move"].includes(tokens[index - 1]?.text as string))
    return behindParameters(tokens, index)
  return ["(", "[", "{"].includes(text) ? behind(tokens, index) : index + 1
}

/**
 * The index behind the item that begins at `index`, behind its attributes, and the modules that it names
 * with a semicolon. It ends with its semicolon, or the brace that closes it. What stands inside other
 * brackets, such as a field, ends at its comma, or with them at the latest.
 */
function skipItem(tokens: Token[], index: number): { end: number; modules: string[] } {
  const text = (at: number) => tokens[at]?.text
  let at = index
  while (text(at) === "#") at = behind(tokens, at + 1)
  if (text(at) === "pub") at = text(at + 1) === "(" ? behind(tokens, at + 1) : at + 1
  // The braces of a `use` do not end it, and a `use` inside a body does not make the item one.
  const isUse = text(at) === "use"
  const modules: string[] = []
  let hasWhere = false
  while (
    at < tokens.length &&
    !/^[;)\]}]$/.test(text(at) as string) &&
    (text(at) !== "{" || isUse) &&
    // The commas between the bounds of a `where` do not end the item.
    (text(at) !== "," || hasWhere)
  ) {
    if (text(at) === "where") hasWhere = true
    if (text(at) === "mod" && text(at + 2) === ";") modules.push(text(at + 1) as string)
    at = stepInItem(tokens, at)
  }
  if (text(at) === "{") at = behind(tokens, at)
  else if (text(at) === ";") at += 1
  return { end: at, modules }
}

/** One branch of a `use`: a name, a group, a star or an alias, behind what stands before it. */
function readUse(
  tokens: Token[],
  index: number,
  before: string[],
  add: (segments: string[], name: string, line: number) => void,
): number {
  const text = (at: number) => tokens[at]?.text
  const lineOf = (at: number) => tokens[at]?.line ?? 1
  const segments = [...before]
  let next = index
  for (;;) {
    if (text(next) === "{") {
      const end = behind(tokens, next)
      next += 1
      while (next < end - 1) next = text(next) === "," ? next + 1 : readUse(tokens, next, segments, add)
      return end
    }
    if (text(next) === "*") {
      add(segments, "*", lineOf(next))
      return next + 1
    }
    if (!isName(text(next))) return next + 1
    // `self` at the end of a group names the module before it.
    if (text(next) !== "self" || segments.length === 0) segments.push(text(next) as string)
    next += 1
    if (text(next) !== "::") break
    next += 1
  }
  const line = lineOf(next - 1)
  if (text(next) !== "as") add(segments, segments.at(-1) as string, line)
  else {
    add(segments, text(next + 1) as string, line)
    next += 2
  }
  return next
}

/** An attribute that begins at `index`, if one does: where it ends, and whether it is for tests alone. */
function attributeAt(
  tokens: Token[],
  index: number,
): { end: number; ofFile: boolean; onlyInTests: boolean } | undefined {
  const text = (at: number) => tokens[at]?.text
  const ofFile = text(index + 1) === "!"
  const start = index + (ofFile ? 2 : 1)
  if (text(index) !== "#" || text(start) !== "[") return undefined
  const end = behind(tokens, start)
  const attribute = tokens
    .slice(start + 1, end - 1)
    .map((token) => token.text)
    .join("")
  return { end, ofFile, onlyInTests: ONLY_IN_TESTS.test(attribute) }
}

/** The paths of the `use` at `index`, and the index of what ends it. */
function useAt(tokens: Token[], index: number): { paths: Omit<Path, "file">[]; end: number } {
  const text = (at: number) => tokens[at]?.text
  const isPublic = text(index - 1) === "pub" || text(index - 1) === ")"
  const paths: Omit<Path, "file">[] = []
  const add = (segments: string[], name: string, line: number) =>
    paths.push({ segments, name, isPublic, line })
  // `use ::name` names another crate.
  let end = text(index + 1) === "::" ? index + 1 : readUse(tokens, index + 1, [], add)
  while (end < tokens.length && text(end) !== ";") end += 1
  return { paths, end }
}

/** The name of the item that is defined at `index`, if one is. */
function definedAt(tokens: Token[], index: number): string | undefined {
  const name = tokens[index + 1]?.text
  return DEFINES.has(tokens[index]!.text) && isName(name) ? name : undefined
}

/** The path in the code that begins with the name at `index`, and the index behind it. */
function pathAt(tokens: Token[], index: number): { segments: string[]; end: number } {
  const text = (at: number) => tokens[at]?.text
  const segments = [text(index) as string]
  let end = index + 1
  for (; text(end) === "::" && isName(text(end + 1)); end += 2) segments.push(text(end + 1) as string)
  return { segments, end: text(end) === "::" ? end + 1 : end }
}

/** Reads one file into the modules it holds, and gives the modules that only a test has. */
function read(entry: RustFile, modules: Map<string, Module>): string[] {
  const tokens = tokensOf(entry.source)
  const text = (index: number) => tokens[index]?.text
  const lineOf = (index: number) => tokens[index]?.line ?? 1
  const names = entry.module.replace(/\.rs$/, "").split("/")
  if (["lib", "mod"].includes(names.at(-1) as string)) names.pop()

  const moduleAt = (path: string[]): Module => {
    const known = modules.get(key(path)) ?? { path, paths: [], items: new Set<string>() }
    modules.set(key(path), known)
    return known
  }
  const onlyInTests: string[] = []
  /** Every open brace, and the module it opened, if it opened one. */
  const open: (string | undefined)[] = []
  const here = () => [...names, ...open.filter((name) => name !== undefined)]
  moduleAt(names)

  let index = 0
  while (index < tokens.length) {
    const one = text(index) as string
    const attribute = attributeAt(tokens, index)
    if (attribute) {
      index = attribute.end
      if (!attribute.onlyInTests) continue
      if (attribute.ofFile) return [...onlyInTests, key(here())]
      const item = skipItem(tokens, index)
      onlyInTests.push(...item.modules.map((name) => key([...here(), name])))
      index = item.end
    } else if (one === "mod" && isName(text(index + 1)) && text(index + 2) === "{") {
      open.push(text(index + 1))
      moduleAt(here())
      index += 3
    } else if (one === "use" && text(index + 1) !== "<") {
      const use = useAt(tokens, index)
      for (const path of use.paths) moduleAt(here()).paths.push({ ...path, file: entry.file })
      index = use.end
    } else if (isName(one) && text(index + 1) === "::" && !["::", "."].includes(text(index - 1) as string)) {
      const { segments, end } = pathAt(tokens, index)
      moduleAt(here()).paths.push({ segments, file: entry.file, line: lineOf(index) })
      index = end
    } else {
      if (one === "{") open.push(undefined)
      if (one === "}") open.pop()
      // An item of a module, and not one of a body or a block inside it.
      const ofModule = open.length === 0 || open.at(-1) !== undefined
      const item = ofModule ? definedAt(tokens, index) : undefined
      if (item !== undefined) moduleAt(here()).items.add(item)
      index += 1
    }
  }
  return onlyInTests
}

/** What each module of the crate uses of another, in the units of the kit. */
export function importsOfCrate(files: RustFile[]): Import[] {
  const modules = new Map<string, Module>()
  const onlyInTests = files.flatMap((file) => read(file, modules))
  for (const name of modules.keys()) {
    if (onlyInTests.some((test) => name === test || name.startsWith(`${test}::`))) modules.delete(name)
  }

  /** Where the segments lead, or undefined when that is another crate. */
  const resolve = (from: Module, segments: string[], seen = new Set<string>()): Target | undefined => {
    let at: Module | undefined = from
    let rest = segments
    if (rest[0] === "crate") {
      at = modules.get("")
      rest = rest.slice(1)
    } else if (rest[0] === "self" || rest[0] === "super") {
      for (; rest[0] === "self" || rest[0] === "super"; rest = rest.slice(1))
        if (rest[0] === "super") at = at && modules.get(key(at.path.slice(0, -1)))
    } else if (follow(from, rest[0] as string, seen) === undefined) return undefined
    for (const name of rest) {
      const next: Target | undefined = at && follow(at, name, seen)
      // What is not known by its name, such as what a macro writes, stands in the module itself.
      if (next === undefined) return at && { module: at, isItem: true }
      if (next.isItem) return next
      at = next.module
    }
    return at && { module: at, isItem: false }
  }

  /** Where a name of a module leads: to a module in it, to an item, or on through a `use`. */
  const follow = (at: Module, name: string, seen: Set<string>): Target | undefined => {
    const child = modules.get(key([...at.path, name]))
    if (child) return { module: child, isItem: false }
    if (at.items.has(name)) return { module: at, isItem: true }
    const step = `${key(at.path)} ${name}`
    if (seen.has(step)) return undefined
    const now = new Set(seen).add(step)
    for (const path of at.paths.filter((entry) => entry.name === name)) {
      const target = resolve(at, path.segments, now)
      if (target) return target
    }
    for (const path of at.paths.filter((entry) => entry.name === "*")) {
      const target = resolve(at, path.segments, now)
      const found = target && follow(target.module, name, now)
      if (found) return found
    }
    return undefined
  }

  const unit = (module: Module) => unitOf(module.path.length === 0 ? ["lib"] : module.path)
  /** The crate itself, `components` and `shared` hand on what their modules hold. */
  const isList = (module: Module) =>
    module.path.length === 0 || ["components", "shared"].includes(key(module.path))

  /** What `use module::*` takes along: the module, and all that a list hands on. */
  const all = (module: Module, seen: Set<Module>): Module[] => {
    if (seen.has(module)) return []
    seen.add(module)
    const onward = module.paths.filter((path) => isList(module) && path.isPublic)
    return [
      module,
      ...onward.flatMap((path) => {
        const target = resolve(module, path.segments)?.module
        if (target === undefined) return []
        return path.name === "*" ? all(target, seen) : [target]
      }),
    ]
  }

  return [...modules.values()].flatMap((module) =>
    module.paths
      // Handing a name on is what a list is for; whoever takes the name has the import.
      .filter((path) => !(path.isPublic && isList(module)))
      .flatMap((path) => {
        const target = resolve(module, path.segments)?.module
        if (target === undefined) return []
        const written = [...path.segments, ...(path.name === "*" ? ["*"] : [])].join("::")
        const targets = path.name === "*" ? all(target, new Set()) : [target]
        return targets.map((to) => ({
          file: path.file,
          line: path.line,
          written,
          from: unit(module),
          to: unit(to),
        }))
      }),
  )
}
