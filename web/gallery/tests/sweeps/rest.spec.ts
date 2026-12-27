// Trial pages for the sweep that looks whether an example rests: each does one thing.

import { openGallery } from "./gallery"
import { unrestOf } from "./rest"
import { expect, test } from "./trial/trial"

const TIMER = "it does not come to rest: a timer still runs after 30 s"
const FRAMES = "it does not come to rest: a frame callback still runs after 30 s"
const ANIMATION = "it does not come to rest: an animation still runs after 30 s"

/** A drawing in which something slides once, or as often as `repeats` says. */
const slides = (repeats: string) =>
  `<svg width="16" height="16"><rect width="8" height="8"><animate attributeName="x" from="0" to="8" dur="1s" ${repeats} /></rect></svg>`

test.describe("an example does not rest", () => {
  test("with a timer that runs again and again", async ({ browser, trial }) => {
    const start = () => {
      const timer = setInterval(() => {}, 900)
      return () => clearInterval(timer)
    }
    expect(await unrestOf(browser, trial({ start }))).toEqual([TIMER])
  })

  test("with a timer that sets the next one", async ({ browser, trial }) => {
    const start = () =>
      void (function again() {
        setTimeout(again, 4000)
      })()
    expect(await unrestOf(browser, trial({ start }))).toEqual([TIMER])
  })

  test("with a frame callback that asks for the next frame", async ({ browser, trial }) => {
    const start = () =>
      void requestAnimationFrame(function frame() {
        requestAnimationFrame(frame)
      })
    expect(await unrestOf(browser, trial({ start }))).toEqual([
      "something still moves after 10 s. An example that moves for ever has `moves`",
    ])
  })

  const turns = "<style>@keyframes turn { to { rotate: 1turn } }</style>"

  test("with an animation of the stylesheet that has no end", async ({ browser, trial }) => {
    const html = `${turns}<p style="animation: turn 1s infinite">x</p>`
    expect(await unrestOf(browser, trial({ html }))).toEqual([ANIMATION])
  })

  test("with a movement inside an SVG that has no end", async ({ browser, trial }) => {
    for (const html of [slides('repeatCount="indefinite"'), slides('repeatDur="indefinite"')])
      expect(await unrestOf(browser, trial({ html })), html).toEqual([ANIMATION])
  })

  test("with an animation that a timer starts, also when the timer runs once", async ({ browser, trial }) => {
    const start = (root: HTMLElement) => {
      const start = () => (root.querySelector("p")!.style.animation = "turn 1s infinite")
      setTimeout(start, 4000)
    }
    expect(await unrestOf(browser, trial({ html: `${turns}<p>x</p>`, start }))).toEqual([ANIMATION])
  })

  test("when something begins again each time that it seems to rest", async ({ browser, trial }) => {
    const start = () => {
      // No timer waits while the message is on its way.
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => setTimeout(() => port2.postMessage(""), 100)
      port2.postMessage("")
    }
    expect(await unrestOf(browser, trial({ start }))).toHaveLength(1)
  })

  test("with a timer that only a step starts", async ({ browser, trial }) => {
    const start = (root: HTMLElement) => {
      root.querySelector("button")!.onclick = () => setInterval(() => {}, 100)
    }
    const html = `<button data-part="control">Start</button>`
    expect(await unrestOf(browser, trial({ html, start, do: [{ press: "control" }] }))).toEqual([
      `${TIMER}, after its steps`,
    ])
  })

  test("with a loop of the kit, unless it says that it moves for ever", async ({ browser }) => {
    test.slow()
    const { examples } = await openGallery()
    const loops = examples.filter(({ example }) => ["springs", "curves", "medium"].includes(example.name))
    expect(loops).toHaveLength(3)
    for (const exhibit of loops) {
      expect(await unrestOf(browser, exhibit)).toEqual([])
      const { moves, ...example } = exhibit.example
      expect(moves).toBe(true)
      // The springs turn with a timer, all others ask for frames alone.
      const why = example.name === "springs" ? TIMER : FRAMES
      expect(await unrestOf(browser, { ...exhibit, example })).toEqual([why])
    }
  })

  test("when it breaks down", async ({ browser, trial }) => {
    const start = () =>
      void setTimeout(() => {
        throw new Error("no such thing")
      }, 4000)
    expect(await unrestOf(browser, trial({ start }))).toEqual(["it breaks down: no such thing"])
  })
})

test.describe("an example rests", () => {
  test("when nothing happens", async ({ browser, trial }) => {
    expect(await unrestOf(browser, trial({ html: "<p>Settings</p>" }))).toEqual([])
  })

  test("once a timer has run out that waits once, and all that it moved stands still", async ({
    browser,
    trial,
  }) => {
    const start = (root: HTMLElement) => {
      // A toast, and the next one behind it.
      setTimeout(() => {
        root.querySelector("p")!.style.opacity = "0"
        setTimeout(() => root.querySelector("p")!.remove(), 4000)
      }, 4000)
    }
    const html = `<p style="transition: opacity 300ms">Saved</p>`
    expect(await unrestOf(browser, trial({ html, start }))).toEqual([])
  })

  test("once a movement has come to its end", async ({ browser, trial }) => {
    const start = (root: HTMLElement) => {
      root.querySelector("p")!.animate({ opacity: [0, 1] }, { duration: 2000, iterations: 2 })
      const since = performance.now()
      requestAnimationFrame(function frame(time) {
        if (time - since < 500) requestAnimationFrame(frame)
      })
    }
    expect(await unrestOf(browser, trial({ html: "<p>Settings</p>", start }))).toEqual([])
  })

  test("when a movement inside an SVG has an end, or none stands there", async ({ browser, trial }) => {
    for (const html of [slides('repeatCount="2"'), slides("")])
      expect(await unrestOf(browser, trial({ html })), html).toEqual([])
  })

  test("when it takes back what it asked for", async ({ browser, trial }) => {
    const start = () => {
      clearInterval(setInterval(() => {}, 100))
      cancelAnimationFrame(requestAnimationFrame(() => {}))
    }
    expect(await unrestOf(browser, trial({ start }))).toEqual([])
  })
})
