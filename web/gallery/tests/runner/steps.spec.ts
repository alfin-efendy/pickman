// The steps of a case, and the time in which they happen. They run in three browsers: a case may be
// tried in each, and none of them does the same with the focus.

import type { Expectation, Step } from "../../../../tools/contracts/types"
import { expect, test, type Build } from "./trial/trial"

test.describe.configure({ mode: "parallel" })

const button = '<button data-part="control">Go</button>'

/** A part that shows only while the rule before it holds. Its place stays, so that nothing moves. */
const shownWith = (selector: string) =>
  `<style>[data-part=panel] { visibility: hidden } ${selector} ~ [data-part=panel] { visibility: visible }</style>${button}<div data-part="panel">Rows</div>`

/** Tells `onPress` on the way down and `onKey` on the way up, and `onKey` with 500 in between. */
const pressed: Build = (root, trial) => {
  let timer: ReturnType<typeof setTimeout>
  root.innerHTML = '<button data-part="control">Go</button>'
  root.onpointerdown = () => {
    trial.emit("onPress")
    timer = setTimeout(() => trial.emit("onKey", 500), 500)
  }
  root.onpointerup = () => trial.emit("onKey")
  return () => clearTimeout(timer)
}

/** Tells every key that it gets, with the words of the web. Safari passes by a button on Tab that has no tabindex. */
const keyed: Build = (root, trial) => {
  root.innerHTML =
    '<button data-part="control" tabindex="0">Go</button><button data-part="panel">Rows</button>'
  root.onkeydown = (event) => trial.emit("onKey", (event.shiftKey ? "Shift+" : "") + event.key)
  root.onclick = () => trial.emit("onPress")
}

/** One line of text that tells each change. */
const written: Build = (root, trial) => {
  root.innerHTML = '<input data-part="control">'
  root.oninput = (event) => trial.emit("onTextChange", (event.target as HTMLInputElement).value)
}

test.describe("the step", () => {
  test("focus gives the focus as a key does: the focus line shows", async ({ run }) => {
    const build = shownWith("button:focus-visible")
    expect(await run(build, { focus: null, visible: { panel: false } })).toEqual([])
    const expected = { focus: "control", visible: { panel: true } }
    expect(await run(build, expected, { do: [{ focus: "control" }] })).toEqual([])
  })

  test("press goes down and up again in the middle of the part", async ({ run }) => {
    const events: [string][] = [["onPress"], ["onKey"]]
    expect(await run(pressed, { events }, { do: [{ press: "control" }] })).toEqual([])
    // What comes from the browser itself: the click of a link, a button or a label.
    expect(await run(keyed, { events: [["onPress"]] }, { do: [{ press: "panel" }] })).toEqual([])
  })

  test("hold lets go after its time", async ({ run }) => {
    const hold = (ms: number): Step => ({ hold: { part: "control", ms } })
    const before: [string][] = [["onPress"], ["onKey"]]
    expect(await run(pressed, { events: before }, { do: [hold(499)] })).toEqual([])
    const after: ([string] | [string, number])[] = [["onPress"], ["onKey", 500], ["onKey"]]
    expect(await run(pressed, { events: after }, { do: [hold(500)] })).toEqual([])
  })

  test("hover brings the mouse there and presses nothing", async ({ run }) => {
    const build = shownWith("button:hover")
    expect(await run(build, { visible: { panel: false } })).toEqual([])
    expect(await run(build, { visible: { panel: true } }, { do: [{ hover: "control" }] })).toEqual([])
    expect(await run(pressed, { events: [] }, { do: [{ hover: "control" }] })).toEqual([])
  })

  test("key presses one key, Space and Shift+Tab too", async ({ run }) => {
    const press = (from: string, key: string) => ({ do: [{ focus: from }, { key }] })
    expect(
      await run(keyed, { events: [["onKey", "Enter"], ["onPress"]] }, press("control", "Enter")),
    ).toEqual([])
    expect(await run(keyed, { events: [["onKey", " "], ["onPress"]] }, press("control", "Space"))).toEqual([])
    expect(await run(keyed, { events: [["onKey", "ArrowDown"]] }, press("control", "ArrowDown"))).toEqual([])
    // The key Shift is one of its own.
    const back = {
      focus: "control",
      events: [
        ["onKey", "Shift+Shift"],
        ["onKey", "Shift+Tab"],
      ],
    }
    expect(await run(keyed, back as never, press("panel", "Shift+Tab"))).toEqual([])
  })

  test("type writes one letter after the other, each with its own event", async ({ run }) => {
    const events: [string, string][] = [
      ["onTextChange", "k"],
      ["onTextChange", "ke"],
      ["onTextChange", "kes"],
    ]
    expect(await run(written, { events }, { do: [{ focus: "control" }, { type: "kes" }] })).toEqual([])
  })

  test("set changes an option as the application does, and tells no event", async ({ run }) => {
    expect(await run("", { visible: { "row/checked": false } })).toEqual([])
    const expected = { visible: { "row/checked": true }, options: { checked: true }, events: [] }
    expect(await run("", expected, { do: [{ set: { checked: true } }] })).toEqual([])
  })

  test("wait lets a timer run out that only waits", async ({ run }) => {
    const waits: Build = (_, trial) => {
      const timer = setTimeout(() => trial.emit("onPress"), 4000)
      return () => clearTimeout(timer)
    }
    expect(await run(waits, { events: [] })).toEqual([])
    expect(await run(waits, { events: [] }, { do: [{ wait: 3999 }] })).toEqual([])
    expect(await run(waits, { events: [["onPress"]] }, { do: [{ wait: 4000 }] })).toEqual([])
    // Two waits are one after the other.
    expect(await run(waits, { events: [["onPress"]] }, { do: [{ wait: 2000 }, { wait: 2000 }] })).toEqual([])
  })

  test("that nobody can carry out ends the case and says why", async ({ run }) => {
    const box = '<div data-part="control">Go</div>'
    for (const [step, said] of [
      [{ press: "panel" }, 'step {"press":"panel"}: there is no part panel to be seen'],
      [{ hover: "panel" }, 'step {"hover":"panel"}: there is no part panel to be seen'],
      [{ focus: "panel" }, 'step {"focus":"panel"}: there is no part panel to be seen'],
      [
        { hold: { part: "panel", ms: 500 } },
        'step {"hold":{"part":"panel","ms":500}}: there is no part panel to be seen',
      ],
      [{ focus: "control" }, 'step {"focus":"control"}: control cannot take the focus'],
      [{ key: "Entr" }, 'step {"key":"Entr"}: no keyboard has a key Entr'],
      [{ swipe: "control" }, 'step {"swipe":"control"}: the runner does not know this step'],
    ] as [Step, string][])
      expect(await run(box, { events: [["onPress"]] }, { do: [step] })).toEqual([said])
  })

  test("focus on a part that is not there is a fault, also where nothing has the focus", async ({ run }) => {
    for (const focus of [null, "panel"])
      expect(await run(button, { focus }, { do: [{ focus: "panel" }] })).toEqual([
        'step {"focus":"panel"}: there is no part panel to be seen',
      ])
  })

  test("focus fails for a part that gives the focus away, or that goes with it", async ({ run }) => {
    const away: Build = (root) => {
      root.innerHTML = '<button data-part="control">Go</button><button data-part="panel">Rows</button>'
      const [control, panel] = root.querySelectorAll("button")
      control!.onfocus = () => panel!.focus()
    }
    expect(await run(away, { focus: "panel" }, { do: [{ focus: "control" }] })).toEqual([
      'step {"focus":"control"}: control did not take the focus, but panel',
    ])
    const goes: Build = (root) => {
      root.innerHTML = '<button data-part="control">Go</button>'
      root.addEventListener("focusin", () => root.replaceChildren())
    }
    expect(await run(goes, { focus: null }, { do: [{ focus: "control" }] })).toEqual([
      'step {"focus":"control"}: control did not take the focus, but nothing',
    ])
  })
})

test.describe("the point that a step strikes", () => {
  /** A scrim over the window with a card in the middle of it. A press on the scrim closes both. */
  const dialog: Build = (root, trial) => {
    root.innerHTML =
      '<div data-part="scrim" style="position: fixed; inset: 0"></div>' +
      '<div data-part="card" style="position: fixed; inset: 0; margin: auto; width: 416px; height: 200px"></div>'
    const scrim = root.querySelector<HTMLElement>("[data-part=scrim]")!
    scrim.onclick = () => {
      root.replaceChildren()
      trial.emit("onPress")
    }
  }

  /** The same without an answer to the scrim. */
  const alertDialog: Build = (root) => {
    root.innerHTML =
      '<div data-part="scrim" style="position: fixed; inset: 0"></div>' +
      '<div data-part="card" style="position: fixed; inset: 0; margin: auto; width: 416px; height: 200px"></div>'
  }

  /** The browser shuts off all that stands outside a modal dialog, so its backdrop gets the press. */
  const modalDialog: Build = (root, trial) => {
    root.innerHTML =
      '<div data-part="scrim" style="position: fixed; inset: 0"></div>' +
      '<dialog data-part="card" style="width: 416px; height: 200px; padding: 0; border: 0"></dialog>'
    const card = root.querySelector("dialog")!
    card.showModal()
    card.onclick = ({ clientX, clientY }) => {
      const { left, top, right, bottom } = card.getBoundingClientRect()
      if (clientX >= left && clientX < right && clientY >= top && clientY < bottom) return
      root.replaceChildren()
      trial.emit("onPress")
    }
  }

  /** A card inside its scrim, where a press beside the card does not reach the scrim itself. */
  const inScrim = (scrim: string, card: string): Build => `(root, trial) => {
    root.innerHTML = '<div data-part="scrim" style="position: fixed; inset: 0; ${scrim}">${card}</div>'
    const card = root.querySelector("[data-part=card]")
    card.showModal?.()
    document.onclick = ({ clientX, clientY }) => {
      const { left, top, right, bottom } = card.getBoundingClientRect()
      if (clientX >= left && clientX < right && clientY >= top && clientY < bottom) return
      root.replaceChildren()
      trial.emit("onPress")
    }
  }`

  const closes: Expectation = { events: [["onPress"]], visible: { card: false } }
  const stays: Expectation = { events: [], visible: { card: true } }
  const onScrim = { do: [{ press: "scrim" }] }

  test("is one of a scrim, not one of the card in its middle", async ({ run }) => {
    expect(await run(dialog, closes, onScrim)).toEqual([])
    expect(await run(alertDialog, closes, onScrim)).toEqual([
      'events: expected [["onPress"]], found []: ["onPress"] is missing',
      "visible: card: expected false, found true",
    ])
  })

  test("finds the Alert Dialog that closes on its scrim", async ({ run }) => {
    expect(await run(alertDialog, stays, onScrim)).toEqual([])
    expect(await run(dialog, stays, onScrim)).toEqual([
      'events: expected [], found [["onPress"]]: ["onPress"] is too many',
      "visible: card: expected true, found false",
    ])
  })

  test("is beside the card too when the scrim stands outside a modal dialog", async ({ run }) => {
    expect(await run(modalDialog, closes, onScrim)).toEqual([])
    expect(await run(modalDialog, stays, onScrim)).toHaveLength(2)
  })

  for (const [what, build] of [
    [
      "a modal dialog",
      inScrim(
        "",
        '<dialog data-part="card" style="width: 416px; height: 200px; padding: 0; border: 0"></dialog>',
      ),
    ],
    [
      "it and takes no pointer",
      inScrim(
        "pointer-events: none",
        '<div data-part="card" style="position: fixed; inset: 0; margin: auto; width: 416px; height: 200px; pointer-events: auto"></div>',
      ),
    ],
  ] as const)
    test(`is beside the card too when the scrim stands around ${what}`, async ({ run }) => {
      expect(await run(build, closes, onScrim)).toEqual([])
      expect(await run(build, stays, onScrim)).toEqual([
        'events: expected [], found [["onPress"]]: ["onPress"] is too many',
        "visible: card: expected true, found false",
      ])
    })

  test("is found in the 16 pixels that a card leaves on a phone", async ({ run }) => {
    const phone = { ...onScrim, window: { width: 448, height: 232 } }
    expect(await run(dialog, closes, phone)).toEqual([])
    expect(await run(modalDialog, closes, phone)).toEqual([])
  })

  /** Tells the part that gets each press and each move of the mouse. */
  const telling = (html: string): Build => `(root, trial) => {
    root.innerHTML = ${JSON.stringify(html)}
    const tell = ({ type, target }) => trial.emit("onKey", type + " " + target.dataset.part)
    root.onpointerdown = tell
    root.onpointerup = tell
    root.onpointermove = tell
  }`
  const at = (part: string, place: string, more = "", inside = "") =>
    `<div data-part="${part}" style="position: fixed; ${place}; ${more}">${inside}</div>`
  const WHOLE = "left: 100px; top: 100px; width: 100px; height: 40px"
  const MIDDLE = "left: 140px; top: 110px; width: 20px; height: 20px"

  test("is the same for hold and hover", async ({ run }) => {
    const covered = telling(at("control", WHOLE) + at("panel", MIDDLE))
    const heard = (...types: string[]) =>
      ({ events: types.map((type) => ["onKey", `${type} control`]) }) as Expectation
    expect(await run(covered, heard("pointermove"), { do: [{ hover: "control" }] })).toEqual([])
    const hold: Step = { hold: { part: "control", ms: 500 } }
    expect(await run(covered, heard("pointermove", "pointerdown", "pointerup"), { do: [hold] })).toEqual([])
  })

  /** Tells where a press lands. */
  const landing = (html: string): Build => `(root, trial) => {
    root.innerHTML = ${JSON.stringify(html)}
    document.onclick = ({ clientX, clientY }) => trial.emit("onKey", clientX + ", " + clientY)
  }`

  for (const [what, html] of [
    [
      "whose middle is free",
      at("control", WHOLE) + at("panel", "left: 100px; top: 100px; width: 20px; height: 40px"),
    ],
    ["that is full of another one", at("control", WHOLE, "", at("panel", WHOLE))],
    [
      "with round corners that is full of another one",
      at("control", WHOLE, "border-radius: 20px", at("panel", WHOLE, "border-radius: 20px")),
    ],
    ["that takes no pointer", at("control", WHOLE, "pointer-events: none")],
    [
      "that takes no pointer and lies on another one",
      at("panel", WHOLE) + at("control", WHOLE, "pointer-events: none"),
    ],
    // As the native control of a checkbox, which has no part of its own and lies over what is drawn.
    [
      "that lies under something of the part around it",
      at("panel", WHOLE, "", `${at("control", WHOLE)}<i style="position: fixed; ${WHOLE}"></i>`),
    ],
  ] as const)
    test(`is the middle of a part ${what}`, async ({ run }) => {
      const middle: Expectation = { events: [["onKey", "150, 120"]] }
      expect(await run(landing(html), middle, { do: [{ press: "control" }] })).toEqual([])
    })

  test("is a fault that names the other part when that lies over all of it", async ({ run }) => {
    const under = `${at("control", WHOLE, "", '<button style="width: 10px; height: 10px"></button>')}${at("panel", WHOLE)}`
    const hold: Step = { hold: { part: "control", ms: 500 } }
    for (const step of [{ press: "control" }, hold, { hover: "control" }] as Step[])
      expect(await run(under, { events: [] }, { do: [step] })).toEqual([
        `step ${JSON.stringify(step)}: control lies under panel`,
      ])
    // The focus needs no point.
    expect(await run(under, { focus: "control" }, { do: [{ focus: "control" }] })).toEqual([])
  })
})

test.describe("a fixture with a component called field", () => {
  const field: Build = (root, trial) => {
    root.innerHTML = '<button data-part="control" aria-label="Of the field">Go</button>'
    root.onclick = () => {
      trial.emit("onPress")
      root.insertAdjacentHTML("beforeend", '<p data-part="panel">Rows</p>')
    }
  }

  test("finds its parts under field, and those of the component without a name before them", async ({
    run,
  }) => {
    const expected = {
      visible: { control: true, panel: false, "field.control": true, "field.panel": true },
      place: [["control", "above", "field.control"]] as [string, "above", string][],
    }
    const build = '<div data-part="control">Go</div>'
    expect(await run(build, expected, { field, do: [{ press: "field.control" }] })).toEqual([])
  })

  test("does not count its events, and knows when it has the focus", async ({ run }) => {
    const steps = [{ press: "field.control" }, { focus: "field.control" }]
    const expected = { events: [], focus: "field.control" }
    expect(await run(pressed, expected, { field, do: steps })).toEqual([])
  })

  test("hands the options and the events of the component on", async ({ run }) => {
    const build: Build = (root, trial) => {
      root.innerHTML = '<button data-part="control">Go</button>'
      root.onclick = () => {
        trial.checked = true
        trial.emit("onCheckedChange", true)
      }
    }
    const expected = { options: { checked: true }, events: [["onCheckedChange", true]] } as never
    expect(await run(build, expected, { field, do: [{ press: "control" }] })).toEqual([])
  })
})

test.describe("time", () => {
  /** Asks for a frame for 300 ms, and has a timer for 200 ms and one for 4000 ms. */
  const moves: Build = (_, trial) => {
    setTimeout(() => trial.emit("onKey", 200), 200)
    const late = setTimeout(() => trial.emit("onKey", 4000), 4000)
    const start = performance.now()
    requestAnimationFrame(function frame(now) {
      if (now < start + 300) requestAnimationFrame(frame)
      else trial.emit("onPress")
    })
    return () => clearTimeout(late)
  }

  test("goes on after the last step only while something moves", async ({ run }) => {
    expect(await run(moves, { events: [["onKey", 200], ["onPress"]], moving: false })).toEqual([])
  })

  test("does not go on for a loop of the kit", async ({ run }) => {
    const waits: Build = (_, trial) => {
      const timer = setTimeout(() => trial.emit("onPress"), 100)
      return () => clearTimeout(timer)
    }
    expect(await run(waits, { events: [], moving: true }, { with: { loops: true } })).toEqual([])
  })

  test("is the one of the case for the stylesheet too, and a transition comes to its end", async ({
    run,
  }) => {
    const grows: Build = (root, trial) => {
      root.innerHTML =
        '<div data-part="control" style="width: 100px; height: 40px; transition: width 1000ms linear"></div>'
      const box = root.firstElementChild as HTMLElement
      box.onclick = () => {
        box.style.width = "300px"
        setTimeout(() => trial.emit("onKey", Math.round(box.getBoundingClientRect().width / 10)), 500)
      }
      box.ontransitionend = () => trial.emit("onPress")
    }
    const expected = {
      events: [["onKey", 20], ["onPress"]] as [[string, number], [string]],
      size: { control: { width: 300 } },
      moving: false,
    }
    expect(await run(grows, expected, { do: [{ press: "control" }] })).toEqual([])
  })

  test("is the one of the case for a date too", async ({ run }) => {
    const dated: Build = (_, trial) => {
      const start = Date.now()
      setTimeout(() => trial.emit("onKey", new Date().getTime() - start), 90_000)
    }
    expect(await run(dated, { events: [["onKey", 90_000]] }, { do: [{ wait: 90_000 }] })).toEqual([])
  })

  test("goes on before a step until its part can be seen", async ({ run }) => {
    const rises: Build = (root, trial) => {
      root.innerHTML = '<button data-part="control" style="position: fixed; top: 1000px">Go</button>'
      const card = root.firstElementChild as HTMLElement
      card.onclick = () => trial.emit("onPress")
      const start = performance.now()
      requestAnimationFrame(function frame(now) {
        const share = Math.min(1, (now - start) / 200)
        card.style.top = `${1000 - 500 * share}px`
        if (share < 1) requestAnimationFrame(frame)
      })
    }
    expect(await run(rises, { events: [["onPress"]] }, { do: [{ press: "control" }] })).toEqual([])
  })

  test("comes to an end: what moves for ever and is no loop of the kit is a fault", async ({ run }) => {
    const forever: Build = () => {
      let next = requestAnimationFrame(function frame() {
        next = requestAnimationFrame(frame)
      })
      return () => cancelAnimationFrame(next)
    }
    expect(await run(forever, { moving: true })).toEqual([
      "something still moves after 10 s. A loop is one of looping()",
    ])
  })
})

test("a case is drawn in the fonts of the kit from its start", async ({ run }) => {
  const told: Build = (_, trial) => {
    for (const face of document.fonts)
      trial.emit("onKey", `${face.family.replaceAll('"', "")} ${face.status}`)
  }
  const events = [
    ["onKey", "Inter loaded"],
    ["onKey", "JetBrains Mono loaded"],
  ] as [string, string][]
  expect(await run(told, { events })).toEqual([])
})

test("a case has its window, its text size and its motion", async ({ run }) => {
  const told: Build = (root, trial) => {
    root.innerHTML = '<div data-part="control" style="width: 2rem; height: 1px"></div>'
    trial.emit("onKey", innerWidth)
    trial.emit("onPress", matchMedia("(prefers-reduced-motion: reduce)").matches)
  }
  const usual = {
    events: [
      ["onKey", 1200],
      ["onPress", false],
    ],
    size: { control: { width: 32 } },
  }
  expect(await run(told, usual as never)).toEqual([])
  const other = {
    events: [
      ["onKey", 639],
      ["onPress", true],
    ],
    size: { control: { width: 64 } },
  }
  const more = { window: { width: 639, height: 800 }, textScale: 2, motion: "reduced" as const }
  expect(await run(told, other as never, more)).toEqual([])
})

test("the focus stands where the browser puts it, also where Tab passes by", async ({ run }) => {
  const passed = '<button data-part="control" tabindex="-1">Go</button><input data-part="panel">'
  expect(await run(passed, { focus: "control" }, { do: [{ key: "Tab" }] })).toEqual([
    "focus: expected control, found panel",
  ])
})

// Safari gives a button no focus on a click, and a panel that gives the focus back has to know it. The
// runner says so and helps nobody along. On a Mac, Safari also passes by a button on Tab that has no tabindex.
// The WebKit of Linux gives the focus as the other browsers do.
test("where a click gives a button no focus, as in Safari, a case says so", async ({ run, browserName }) => {
  const found = await run(button, { focus: "control" }, { do: [{ press: "control" }] })
  const asSafari = browserName === "webkit" && process.platform !== "linux"
  expect(found).toEqual(asSafari ? ["focus: expected control, found nothing"] : [])
})
