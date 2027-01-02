import { describe, expect, test } from "bun:test"

import { resultsText } from "./results"
import { defaultWords, type Words } from "./words"

const own: Words = {
  close: "Tutup",
  back: "Kembali",
  noResults: "Tidak ada hasil",
  oneResult: "Satu hasil",
  results: "Ada {count} hasil",
  loading: "Memuat",
  notifications: "Pemberitahuan",
  cut: "Potong",
  copy: "Salin",
  paste: "Tempel",
  selectAll: "Pilih semua",
}

const { back: _back, ...withoutBack } = own

// Must not compile. tsc, which `bun run check web` runs, fails when the line below does.
// @ts-expect-error Property 'back' is missing
const incomplete: Words = withoutBack
void incomplete

describe("the words of the kit", () => {
  test("are the English texts of components.md", () => {
    expect(defaultWords).toEqual({
      close: "Close",
      back: "Back",
      noResults: "No results",
      oneResult: "1 result",
      results: "{count} results",
      loading: "Loading",
      notifications: "Notifications",
      cut: "Cut",
      copy: "Copy",
      paste: "Paste",
      selectAll: "Select all",
    })
  })
})

describe("resultsText", () => {
  test("says no results, one result, or their number", () => {
    expect([0, 1, 2, 1284].map((count) => resultsText(defaultWords, count))).toEqual([
      "No results",
      "1 result",
      "2 results",
      "1284 results",
    ])
  })

  test("takes the words of the application, with the number where its text wants it", () => {
    expect([0, 1, 2].map((count) => resultsText(own, count))).toEqual([
      "Tidak ada hasil",
      "Satu hasil",
      "Ada 2 hasil",
    ])
  })
})
