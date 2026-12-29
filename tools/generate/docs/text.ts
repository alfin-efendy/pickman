// How the documentation pages put single things into Markdown: code, a text of a contract, a table.

import type { Platform } from "../../contracts/types"

/** A platform as a sentence and a cell name it. */
export const PLATFORM_NAMES: Record<Platform, string> = { web: "web", flutter: "Flutter", egui: "egui" }

export const code = (text: string): string => `\`${text}\``

const joined = (last: string) => (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}`
/** `a, b and c` */
export const and = joined("and")
/** `a, b or c` */
export const or = joined("or")

/** The cell for the platforms that something exists on. */
export const platformsIn = (only: Platform[] | undefined): string =>
  only ? and(only.map((platform) => PLATFORM_NAMES[platform])) : "all"

/**
 * What Markdown takes for its own inside a line: tags, emphasis, links, a backtick without a second one,
 * and the names of characters such as `&lt;`. An underscore between two letters means nothing to it.
 */
const INSIDE = /[\\<*[~`]|(?<![^\W_])_|_(?![^\W_])|&(?=#?\w+;)/g
/** What makes a heading, a quote or a list of a line that begins with it. */
const IN_FRONT = /^(?:#{1,6}(?= )|[-+](?= )|>|\d{1,9}(?=[.)] ))/

/**
 * A text of a contract on one line. It is plain text with code between backticks. Outside of the code,
 * what Markdown would take for its own is escaped.
 */
export const prose = (text: string | undefined): string =>
  (text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(`[^`]*`)/)
    .map((piece, index) => (index % 2 === 0 ? piece.replace(INSIDE, "\\$&") : piece))
    .join("")
    // The sign behind a number is what makes a list of it, and a number itself cannot be escaped.
    .replace(IN_FRONT, (found) => (/\d/.test(found) ? `${found}\\` : `\\${found}`))

/** A table. A `|` in a cell would begin the next one, also inside of code, so each is escaped. */
export function table(head: string[], rows: string[][]): string {
  const cellOf = (text: string) => (text ? ` ${text.replaceAll("|", "\\|")} ` : " ")
  const line = (cells: string[]) => `|${cells.map(cellOf).join("|")}|`
  return [line(head), `|${"---|".repeat(head.length)}`, ...rows.map(line)].join("\n")
}

/** Headings, paragraphs and tables, with an empty line between them. */
export const blocks = (...parts: (string | false | undefined)[]): string => parts.filter(Boolean).join("\n\n")

export const bullets = (lines: string[]): string => lines.map((line) => `- ${line}`).join("\n")
