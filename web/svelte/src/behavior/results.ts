import type { Words } from "./words"

/** What a list says about the number of its rows, in the words of the application. */
export function resultsText(words: Words, count: number): string {
  if (count === 0) return words.noResults
  if (count === 1) return words.oneResult
  return words.results.replaceAll("{count}", String(count))
}
