// What a file of the web or of Dart imports, read from its text. The checker uses no npm packages,
// and Bun's own reader of imports leaves out those that take only a type, so the text is read here:
// first its comments and its strings are taken out, then what is left is searched for imports.

/** What stands behind an import, and the line it stands on. */
export type Written = { path: string; line: number }

type Language = "ts" | "css" | "dart"

/**
 * The code of a file without its comments, and with `"3"` in place of its fourth string. Every line
 * end stays, so a place in the code still tells its line. A string whose text is put together while
 * the program runs stands in the list as undefined.
 */
type Masked = { code: string; strings: (string | undefined)[] }

/** After one of these a slash in TypeScript begins a pattern, and else it divides. */
const BEFORE_PATTERN =
  /(^|[(,=:[!&|?{};+\-*%<>~^]|(^|[^\w$.])(return|typeof|case|in|of|do|else|void|delete|await|yield|throw))\s*$/

function mask(source: string, language: Language): Masked {
  const strings: (string | undefined)[] = []
  let code = ""
  let at = 0

  /** Passes over what is not code, and keeps its line ends. */
  const skipTo = (end: number) => {
    code += source.slice(at, end).replace(/[^\n]+/g, " ")
    at = end
  }

  const skipBlockComment = () => {
    let depth = 1
    let end = at + 2
    while (end < source.length && depth > 0) {
      const two = source.slice(end, end + 2)
      if (two === "*/") depth -= 1
      // Only Dart puts a comment inside a comment.
      else if (two === "/*" && language === "dart") depth += 1
      else {
        end += 1
        continue
      }
      end += 2
    }
    skipTo(end)
  }

  const readString = (quote: string, options: { raw?: boolean; lines: boolean; filled?: RegExp }) => {
    const index = strings.push("") - 1
    code += `"${index}"`
    at += quote.length
    let text = ""
    let whole = true
    while (at < source.length && !source.startsWith(quote, at)) {
      const rest = source.slice(at, at + 2)
      if (rest[0] === "\n" && !options.lines) break // It was no string, or it is broken.
      if (rest[0] === "\\" && !options.raw) {
        text += rest
        skipTo(at + 2)
      } else if (options.filled?.test(rest)) {
        whole = false
        at += rest.indexOf("{") + 1
        readCode(true)
      } else {
        text += rest[0]
        skipTo(at + 1)
      }
    }
    if (source.startsWith(quote, at)) at += quote.length
    strings[index] = whole ? text : undefined
  }

  /** A string in quotes, which Dart also writes with three of them and raw. */
  const readQuoted = (quote: string) => {
    const triple = language === "dart" && source.startsWith(quote.repeat(3), at)
    const raw = language === "dart" && /(^|[^\w$])r$/.test(code.slice(-2))
    readString(triple ? quote.repeat(3) : quote, {
      raw,
      lines: triple,
      ...(language === "dart" && !raw ? { filled: /^\$\{/ } : {}),
    })
  }

  const skipPattern = () => {
    const pattern = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//.exec(source.slice(at, at + 2000))
    skipTo(at + (pattern?.[0].length ?? 1))
  }

  /** Reads to the end of the file, or to the brace that ends the code inside a string. */
  const readCode = (inString: boolean) => {
    let depth = 0
    while (at < source.length) {
      const one = source[at] as string
      const two = source.slice(at, at + 2)
      if (two === "/*") skipBlockComment()
      else if (two === "//" && language !== "css") {
        const end = source.indexOf("\n", at)
        skipTo(end === -1 ? source.length : end)
      } else if (one === '"' || one === "'") readQuoted(one)
      else if (one === "`" && language === "ts") readString("`", { lines: true, filled: /^\$\{/ })
      else if (one === "/" && language === "ts" && BEFORE_PATTERN.test(code.slice(-20))) skipPattern()
      else {
        if (inString && one === "}" && depth === 0) {
          at += 1
          return
        }
        if (one === "{") depth += 1
        if (one === "}") depth -= 1
        code += one
        at += 1
      }
    }
  }

  readCode(false)
  return { code, strings }
}

const lineAt = (text: string, index: number) => text.slice(0, index).split("\n").length

/** Each string of the masked code that one of these patterns finds, in its group `at`. */
function found({ code, strings }: Masked, pattern: RegExp): Written[] {
  return [...code.matchAll(pattern)].flatMap((match) => {
    const path = strings[Number(match.groups?.["at"])]
    return path === undefined ? [] : [{ path, line: lineAt(code, match.index + match[0].length) }]
  })
}

/** `from "…"`, `import "…"`, `import("…")` and `require("…")`. */
const IN_TYPESCRIPT = /(?<![\w$.])(?:from\s*|import\s*\(?\s*|require\s*\(\s*)"(?<at>\d+)"/g

const ofTypeScript = (source: string) => found(mask(source, "ts"), IN_TYPESCRIPT)

function ofStylesheet(source: string): Written[] {
  const masked = mask(source, "css")
  const pattern = /@import\s+(?:url\(\s*)?(?:"(?<at>\d+)"|(?<plain>[^\s"');]+))/g
  return [...masked.code.matchAll(pattern)].flatMap((match) => {
    const path = match.groups?.["plain"] ?? masked.strings[Number(match.groups?.["at"])]
    if (path === undefined) return []
    // In a stylesheet a plain name is a file beside it.
    const beside = /^[\w-]+(\.[\w-]+)*\.css$/.test(path)
    return [{ path: beside ? `./${path}` : path, line: lineAt(masked.code, match.index) }]
  })
}

/** The scripts and the style of a Svelte file, and what its markup imports while it runs. */
function ofSvelte(source: string): Written[] {
  const attributes = `(?:[^>"']|"[^"]*"|'[^']*')*`
  const blocks = new RegExp(
    `<!--[\\s\\S]*?-->|(<(script|style)\\b${attributes}>)([\\s\\S]*?)</\\2\\s*>|import\\s*\\(\\s*(["'\`])([^"'\`$]+)\\4`,
    "g",
  )
  return [...source.matchAll(blocks)].flatMap((match) => {
    const [, opening, kind, inside, , later] = match
    if (later !== undefined) return [{ path: later, line: lineAt(source, match.index) }]
    if (opening === undefined || inside === undefined) return []
    const before = lineAt(source, match.index + opening.length) - 1
    const read = kind === "script" ? ofTypeScript(inside) : ofStylesheet(inside)
    return read.map(({ path, line }) => ({ path, line: line + before }))
  })
}

/** Every import of a script, a stylesheet or a Svelte file, those that take only a type as well. */
export function importsOfWeb(file: string, source: string): Written[] {
  if (file.endsWith(".svelte")) return ofSvelte(source)
  return file.endsWith(".css") ? ofStylesheet(source) : ofTypeScript(source)
}

/** Every import, export and part of a Dart file, with each way of a conditional one. */
export function importsOfDart(source: string): Written[] {
  const { code, strings } = mask(source, "dart")
  return [...code.matchAll(/(?<![\w$.])(?:import|export|part)\s*(?="\d+")[^;]*/g)].flatMap((directive) =>
    // The condition in brackets may hold a string of its own.
    [...directive[0].matchAll(/\([^)]*\)|"(\d+)"/g)].flatMap((match) => {
      const path = strings[Number(match[1] ?? -1)]
      return path === undefined ? [] : [{ path, line: lineAt(code, directive.index + match.index) }]
    }),
  )
}
