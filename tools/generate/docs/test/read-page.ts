// How the tests read a documentation page: its headings, what stands below one, and its tables.

export const SECTIONS = [
  "Use and alternatives",
  "Example",
  "Parts",
  "Options",
  "States and keys",
  "Motion",
  "Differences between platforms",
  "Wording",
]

/** The headings of one level, in their order. */
export const headings = (text: string, level: number): string[] =>
  text
    .split("\n")
    .flatMap((line) => (line.startsWith(`${"#".repeat(level)} `) ? [line.slice(level + 1)] : []))

/** What stands below a heading, up to the next one of its level or above. */
export function below(text: string, level: number, heading: string): string {
  const lines = text.split("\n")
  const start = lines.indexOf(`${"#".repeat(level)} ${heading}`)
  if (start < 0) return `there is no heading "${heading}"`
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => new RegExp(`^#{1,${level}} `).test(line))
  return rest
    .slice(0, end < 0 ? undefined : end)
    .join("\n")
    .trim()
}

/** The rows of every table in a text, below their heads, as cells. A `\|` is a `|` inside a cell. */
export const rows = (text: string): string[][] =>
  text
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .filter(
      (_line, index, lines) => !/^\|(-+\|)+$/.test(lines[index]!) && !/^\|-/.test(lines[index + 1] ?? ""),
    )
    .map((line) =>
      line
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim().replaceAll("\\|", "|")),
    )

export const rowOf = (text: string, first: string): string[] | undefined =>
  rows(text).find((cells) => cells[0] === first)

export const heads = (text: string): string[] =>
  text.split("\n").filter((_line, index, lines) => /^\|-/.test(lines[index + 1] ?? ""))

/** How many cells the lines of each table have. A sound table has one number. */
export const widths = (text: string): number[][] =>
  text
    .split("\n\n")
    .filter((block) => block.startsWith("|"))
    .map((table) => [...new Set(table.split("\n").map((line) => line.split(/(?<!\\)\|/).length))])
