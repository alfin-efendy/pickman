// Trial pages for the sweep without JavaScript: each has a text that only a script brings.

import { bundle } from "../runner/bundle"
import { onServer } from "./on-server"
import { missingWithoutScripts, type Server } from "./plain"
import { clips, holds, lies, row, stands } from "./trial/pill"
import { expect, test } from "./trial/trial"

/** The same fault in both modes. */
const inBoth = (fault: string) => [`${fault}, in light`, `${fault}, in dark`]

test.describe("without JavaScript the sweep misses", () => {
  test("a text that only a script writes", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => void (root.querySelector("p")!.textContent = "Settings")
    const exhibit = trial({ html: "<h2>Theme</h2><p></p>", start })
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual(
      inBoth('the text "Settings" is not there without JavaScript'),
    )
  })

  test("one of two equal texts", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => void root.append(root.querySelector("p")!.cloneNode(true))
    expect(await missingWithoutScripts(browser, trial({ html: "<p>Allow</p>", start }), render)).toEqual(
      inBoth('the text "Allow" is not there without JavaScript'),
    )
  })

  // It stands on the page, and nobody sees it.
  for (const hidden of ["opacity: 0", "visibility: hidden", "display: none", "height: 0; overflow: hidden"])
    test(`a text that waits for a script with ${hidden}`, async ({ browser, trial, render }) => {
      const start = (root: HTMLElement) => root.querySelector("p")!.removeAttribute("style")
      const exhibit = trial({ html: `<p style="${hidden}">Settings</p>`, start })
      expect(await missingWithoutScripts(browser, exhibit, render)).toEqual(
        inBoth('the text "Settings" is not there without JavaScript'),
      )
    })

  test("a text that a script of the page itself shows", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => void (root.querySelector("p")!.hidden = false)
    const html = '<p hidden>Settings</p><script>document.querySelector("p").hidden = false</script>'
    expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual(
      inBoth('the text "Settings" is not there without JavaScript'),
    )
  })

  // The stylesheet moves it, and only a script keeps it there or lets it come.
  for (const [how, style, keep] of [
    ["the stylesheet takes away", "animation: leave 5s both", "animation: none"],
    [
      "the stylesheet would fade in if a script let it",
      "animation: leave 5s reverse both paused",
      "animation: none",
    ],
  ] as const)
    test(`a text that ${how}`, async ({ browser, trial, render }) => {
      const start = (root: HTMLElement) => {
        const text = root.querySelector<HTMLElement>("p")!
        text.style.cssText = text.dataset["then"]!
      }
      const html = `<style>@keyframes leave { to { opacity: 0 } }</style><p style="${style}" data-then="${keep}">Settings</p>`
      expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual(
        inBoth('the text "Settings" is not there without JavaScript'),
      )
    })

  test("a text that lies outside the window until a script places it", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => root.querySelector("p")!.removeAttribute("style")
    const exhibit = trial({ html: '<p style="position: fixed; left: -999px">Settings</p>', start })
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual(
      inBoth('the text "Settings" leaves the window without JavaScript'),
    )
  })

  test("a colour that only a script gives, in one mode", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => {
      if (matchMedia("(prefers-color-scheme: dark)").matches)
        root.querySelector("p")!.style.color = "rgb(242, 242, 242)"
    }
    const exhibit = trial({ html: '<p style="color: rgb(11, 11, 11)">Settings</p>', start })
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual([
      'the text "Settings" is rgb(11, 11, 11) on rgb(21, 21, 21) without JavaScript, and rgb(242, 242, 242) on rgb(21, 21, 21) with it, in dark',
    ])
  })

  test("the pill of a row, which only a script brings or puts in its place", async ({
    browser,
    trial,
    render,
  }) => {
    const chosen = "rgb(255, 255, 255) on rgb(23, 23, 23)"
    const other = "rgb(98, 98, 98) on rgb(245, 245, 245)"
    const late = await missingWithoutScripts(browser, trial({ html: row(), start: clips }), render)
    expect(late).toEqual(inBoth(`the text "Light" is ${other} without JavaScript, and ${chosen} with it`))
    const misplaced = trial({ html: row("Light", "Dark"), start: clips })
    expect(await missingWithoutScripts(browser, misplaced, render)).toEqual(
      inBoth(`the text "Dark" is ${chosen} without JavaScript, and ${other} with it`),
    )
    const halfway = String(clips).replace("0.8", "12") as never
    expect(
      await missingWithoutScripts(browser, trial({ html: row("Light"), start: halfway }), render),
    ).toEqual(inBoth(`the text "Light" is ${chosen} without JavaScript, and ${other} with it`))
  })

  test("the pill behind a label that has the colour for it already", async ({ browser, trial, render }) => {
    const html = row("Light").replace("; background: rgb(23, 23, 23)", "")
    expect(await missingWithoutScripts(browser, trial({ html, start: stands }), render)).toEqual(
      inBoth(
        'the text "Light" is rgb(255, 255, 255) on rgb(245, 245, 245) without JavaScript, and rgb(255, 255, 255) on rgb(23, 23, 23) with it',
      ),
    )
  })

  // Neither is the second copy of a label, as in a pill.
  for (const words of ["⌘S", "Save"])
    test(`a text of its own that no screen reader hears: ${words}`, async ({ browser, trial, render }) => {
      const start = `(root) => root.insertAdjacentHTML("beforeend", '<i aria-hidden="true">${words}</i>')`
      const exhibit = trial({ html: "<p>Save</p>", start: start as never })
      expect(await missingWithoutScripts(browser, exhibit, render)).toEqual(
        inBoth(`the text "${words}" is not there without JavaScript`),
      )
    })

  test("a fill behind a text that only a script gives", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => void (root.querySelector("p")!.style.background = "rgb(255, 0, 0)")
    const exhibit = trial({ html: '<p style="color: rgb(0, 0, 0)">Settings</p>', start })
    const [light] = await missingWithoutScripts(browser, exhibit, render)
    expect(light).toBe(
      'the text "Settings" is rgb(0, 0, 0) on rgb(252, 252, 252) without JavaScript, and rgb(0, 0, 0) on rgb(255, 0, 0) with it, in light',
    )
  })

  test("the text of a field, and a name for a screen reader", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => {
      root.querySelector("input")!.value = "kestrel-3"
      root.querySelector("i")!.setAttribute("aria-label", "Loading")
    }
    const exhibit = trial({ html: '<input /><i role="status">…</i>', start })
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual(
      [
        ...inBoth('the text "kestrel-3" is not there without JavaScript'),
        ...inBoth('the name "Loading" is not there without JavaScript'),
      ].sort((one, other) => Number(one.endsWith("dark")) - Number(other.endsWith("dark"))),
    )
  })

  test("a text that only a server with the oldest Svelte leaves to a script", async ({
    browser,
    trial,
    render,
  }) => {
    const exhibit = trial({})
    exhibit.asked = { ...exhibit.asked, component: "field" }
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual([])
    const oldest: Server = {
      ...(await onServer<typeof import("./trial/server")>("tests/sweeps/trial/server.ts", "oldest")),
      bundle: await bundle("tests/sweeps/trial/page.ts", "oldest"),
    }
    expect(await missingWithoutScripts(browser, exhibit, render, oldest)).toEqual(
      inBoth('the text "kestrel-3" is not there without JavaScript').map(
        (fault) => `${fault}, with the oldest Svelte`,
      ),
    )
    // What is wrong with both is named once.
    const start = (root: HTMLElement) => void (root.querySelector("p")!.textContent = "Settings")
    expect(await missingWithoutScripts(browser, trial({ html: "<p></p>", start }), render, oldest)).toEqual(
      inBoth('the text "Settings" is not there without JavaScript'),
    )
    const breaks = () => Promise.reject(new Error("window is not defined"))
    expect(await missingWithoutScripts(browser, trial({}), render, { ...oldest, render: breaks })).toEqual([
      "a server cannot render it: window is not defined, with the oldest Svelte",
    ])
  })

  test("all of an example that a server cannot render", async ({ browser, trial }) => {
    const breaks = () => Promise.reject(new Error("window is not defined"))
    expect(await missingWithoutScripts(browser, trial({ html: "<p>Settings</p>" }), breaks)).toEqual([
      "a server cannot render it: window is not defined",
    ])
  })
})

test.describe("without JavaScript the sweep misses nothing", () => {
  test("of texts that a server renders in the colours of the theme", async ({ browser, trial, render }) => {
    const html = [
      '<p style="color: var(--pm-color-muted-foreground); background: var(--pm-color-card)">Settings</p>',
      '<input value="kestrel-3" /><i role="status" aria-label="Loading">…</i>',
      // Hidden with and without JavaScript.
      '<p style="opacity: 0">Copied</p>',
    ].join("")
    for (const more of [{}, { textScale: 2 }, { moves: true }, { window: { width: 320, height: 200 } }])
      expect(await missingWithoutScripts(browser, trial({ html, ...more }), render)).toEqual([])
  })

  test("of a row whose pill holds the labels a second time", async ({ browser, trial, render }) => {
    for (const start of [clips, holds, lies])
      expect(await missingWithoutScripts(browser, trial({ html: row("Light"), start }), render)).toEqual([])
  })

  test("of a row in which something else is the fill behind a label", async ({ browser, trial, render }) => {
    expect(
      await missingWithoutScripts(browser, trial({ html: row("Light"), start: stands }), render),
    ).toEqual([])
    // The server has put the pill into the entry, beside its label.
    const inside = row("Light")
      .replace("; background: rgb(23, 23, 23)", "; position: relative")
      .replace(
        "Light",
        '<i style="position: absolute; inset: 0; background: rgb(23, 23, 23)"></i><span style="position: relative">Light</span>',
      )
    const takes = `(root) => { root.querySelector("i").remove(); (${String(clips)})(root) }`
    expect(
      await missingWithoutScripts(browser, trial({ html: inside, start: takes as never }), render),
    ).toEqual([])
  })

  test("of a highlight that a script puts behind a row", async ({ browser, trial, render }) => {
    const html =
      '<div style="position: relative; z-index: 0; background: rgb(252, 252, 252); color: rgb(36, 36, 36)">Rename</div>'
    const start = (root: HTMLElement) =>
      root.firstElementChild!.insertAdjacentHTML(
        "beforeend",
        '<i style="position: absolute; inset: 0; z-index: -1; background: rgb(230, 230, 230)"></i>',
      )
    expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual([])
  })

  test("of a row with a pill that goes on out of sight", async ({ browser, trial, render }) => {
    const html = `<section style="width: 90px; overflow-x: auto">${row("Light")}</section>`
    for (const start of [clips, holds, lies])
      expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual([])
  })

  test("of such a row on a page that is hidden behind something modal", async ({
    browser,
    trial,
    render,
  }) => {
    const html = `<main inert aria-hidden="true">${row("Light")}</main>`
    for (const start of [clips, holds, lies])
      expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual([])
  })

  test("of a name in a pill, which no screen reader says there", async ({ browser, trial, render }) => {
    const html = row("Light").replace("<b", '<b role="img" aria-label="Follow the system"')
    expect(await missingWithoutScripts(browser, trial({ html, start: clips }), render)).toEqual([])
  })

  // So slow, and there only at the end, that a page read while it moves fails each time and not by chance.
  for (const [how, style] of [
    ["@keyframes", "@keyframes enter { from { opacity: 0 } } p { animation: enter 5s step-end }"],
    ["@starting-style", "p { transition: opacity 5s step-end } @starting-style { p { opacity: 0 } }"],
    [
      "a colour that a text takes from what is around it",
      // The text itself begins to move only when what is around it has come to its end.
      "div { transition: color 5s step-end } p { transition: color 5s } @starting-style { div { color: rgb(9, 9, 9) } }",
    ],
  ] as const)
    test(`of a text that the stylesheet itself fades in: ${how}`, async ({ browser, trial, render }) => {
      const html = `<style>${style}</style><div><p>Settings</p></div>`
      expect(await missingWithoutScripts(browser, trial({ html }), render)).toEqual([])
    })

  test("when a script takes something away", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => root.querySelector("noscript, p")!.remove()
    const html = "<p>This page is loading.</p><p>Settings</p>"
    expect(await missingWithoutScripts(browser, trial({ html, start }), render)).toEqual([])
  })

  test("when only a step brings a text", async ({ browser, trial, render }) => {
    const start = (root: HTMLElement) => {
      root.querySelector("button")!.onclick = () => root.append("Saved")
    }
    const html = '<button data-part="control">Save</button>'
    const exhibit = trial({ html, start, do: [{ press: "control" }] })
    expect(await missingWithoutScripts(browser, exhibit, render)).toEqual([])
  })
})
