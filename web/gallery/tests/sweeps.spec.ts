// What every example of every page keeps to: it rests, it grows with the text, it can be read without
// JavaScript, from a server with the newest Svelte and with the oldest, and its window holds all of it. A new page is found by itself, and so is a new example.
//
//     bun run playwright test sweeps.spec --grep "spinner,"      the examples of one page
//
// A page with something that opens is looked at once more: however often that opens, it leaves nothing behind.
//
// The fourth sweep pictures them all: `bun run pictures web`.

import { expect, test } from "@playwright/test"

import { openGallery } from "./sweeps/gallery"
import { leaksOf, openedOf, opens } from "./sweeps/leaks"
import { leftOutOf } from "./sweeps/picture"
import { missingWithoutScripts } from "./sweeps/plain"
import { unrestOf } from "./sweeps/rest"
import { cutsOf } from "./sweeps/text"

test.describe.configure({ mode: "parallel" })

const { examples, around, render, oldest } = await openGallery()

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
    expect(await missingWithoutScripts(browser, exhibit, render, await oldest())).toEqual([])
  })

  // No picture is made of what stands around the pages.
  if (!around.includes(exhibit))
    test(`${name}: fits into its window`, async ({ browser }) => {
      expect(await leftOutOf(browser, exhibit)).toEqual([])
    })
}

for (const name of new Set(examples.filter(opens).map(({ page }) => page)))
  test(`${name}: leaves nothing behind after 200 openings`, async ({ browser }) => {
    // Half a minute on a machine that does nothing else.
    test.setTimeout(120_000)
    const exhibit = openedOf(examples.filter(({ page }) => page === name))
    expect(exhibit, "an example beside the first one, whose options can be set").toBeDefined()
    expect(await leaksOf(browser, exhibit!)).toEqual([])
  })
