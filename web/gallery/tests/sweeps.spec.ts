// Three rules that every example of every page keeps: it rests, it grows with the text, and it can be
// read without JavaScript. A new page is found by itself, and so is a new example.
//
//     bun run playwright test sweeps.spec --grep "spinner,"      the examples of one page
//
// The fourth sweep pictures them all: `bun run pictures web`.

import { expect, test } from "@playwright/test"

import { openGallery } from "./sweeps/gallery"
import { missingWithoutScripts } from "./sweeps/plain"
import { unrestOf } from "./sweeps/rest"
import { cutsOf } from "./sweeps/text"

test.describe.configure({ mode: "parallel" })

const { examples, around, render } = await openGallery()

for (const exhibit of [...around, ...examples]) {
  const name = `${exhibit.page}, ${exhibit.example.name}`

  if (!exhibit.example.moves)
    test(`${name}: rests`, async ({ browser }) => {
      expect(await unrestOf(browser, exhibit)).toEqual([])
    })

  test(`${name}: has room for text at 200%`, async ({ browser }) => {
    expect(await cutsOf(browser, exhibit)).toEqual([])
  })

  test(`${name}: can be read without JavaScript`, async ({ browser }) => {
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual([])
  })
}
