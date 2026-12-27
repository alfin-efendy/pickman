// The runner itself: a component with one fault is reported with what the case expects and what the
// runner found, and the same component without the fault passes the same case.

import type { Expectation, Step } from "../../../../tools/contracts/types"
import { expect, test, type Build } from "./trial/trial"

test.describe.configure({ mode: "parallel" })

type Fault = {
  steps?: Step[]
  expected: Expectation
  right: Build
  wrong: Build
  said: string
}

const fault = (what: string, { steps = [], expected, right, wrong, said }: Fault) =>
  test(`the runner reports ${what}`, async ({ run }) => {
    expect(await run(right, expected, { do: steps })).toEqual([])
    expect(await run(wrong, expected, { do: steps })).toEqual([said])
  })

const press: Step = { press: "control" }
const button = (attributes = "", label = "Copy path") =>
  `<button data-part="control" ${attributes}>${label}</button>`
const box = (part: string, style: string, inside = "") =>
  `<div data-part="${part}" style="${style}">${inside}</div>`

fault("an event that is missing", {
  steps: [press],
  expected: { events: [["onPress"], ["onCheckedChange", true]] },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => {
      trial.emit("onPress")
      trial.emit("onCheckedChange", true)
    }
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onPress")
  },
  said: 'events: expected [["onPress"],["onCheckedChange",true]], found [["onPress"]]: ["onCheckedChange",true] is missing',
})

fault("an event too many", {
  steps: [press],
  expected: { events: [["onPress"]] },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onPress")
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onpointerdown = () => trial.emit("onPress")
    root.onclick = () => trial.emit("onPress")
  },
  said: 'events: expected [["onPress"]], found [["onPress"],["onPress"]]: ["onPress"] is too many',
})

fault("two events out of order", {
  steps: [press],
  expected: { events: [["onCheckedChange", true], ["onPress"]] },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => {
      trial.emit("onCheckedChange", true)
      trial.emit("onPress")
    }
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => {
      trial.emit("onPress")
      trial.emit("onCheckedChange", true)
    }
  },
  said: 'events: expected [["onCheckedChange",true],["onPress"]], found [["onPress"],["onCheckedChange",true]]: they are out of order',
})

fault("an event with another value", {
  steps: [press],
  expected: { events: [["onCheckedChange", true]] },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onCheckedChange", true)
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onCheckedChange")
  },
  said: 'events: expected [["onCheckedChange",true]], found [["onCheckedChange"]]: ["onCheckedChange",true] is missing, ["onCheckedChange"] is too many',
})

// The event alone changes nothing: `bind:checked` has to work as well.
fault("an option", {
  steps: [press],
  expected: { options: { checked: true } },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => (trial.checked = true)
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onCheckedChange", true)
  },
  said: "options: checked: expected true, found false",
})

fault("an option that the component has set to null, where its default is expected", {
  steps: [press],
  expected: { options: { text: "" } },
  right: button(),
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => (trial.text = null as never)
  },
  said: 'options: text: expected "", found null',
})

fault("an option that the component has set to undefined, where null is expected", {
  steps: [press],
  expected: { options: { text: null } },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => (trial.text = null as never)
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => (trial.text = undefined as never)
  },
  said: "options: text: expected null, found nothing",
})

fault("an event with undefined, where null is expected", {
  steps: [press],
  expected: { events: [["onTextChange", null]] },
  right: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onTextChange", null)
  },
  wrong: (root, trial) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => trial.emit("onTextChange", undefined)
  },
  said: 'events: expected [["onTextChange",null]], found [["onTextChange",nothing]]: ["onTextChange",null] is missing, ["onTextChange",nothing] is too many',
})

test("the runner says that no text can be selected in what has the focus", async ({ run }) => {
  expect(await run(button(), { selection: "path" }, { do: [{ focus: "control" }] })).toEqual([
    'selection: expected "path", found nothing',
  ])
})

fault("the focus", {
  steps: [{ key: "Tab" }],
  expected: { focus: "control" },
  right: button(),
  wrong: `${button("disabled")}<button data-part="panel">Rows</button>`,
  said: "focus: expected control, found panel",
})

fault("the focus where nothing may have it", {
  steps: [{ key: "Tab" }],
  expected: { focus: null },
  right: button("disabled"),
  wrong: button(),
  said: "focus: expected nothing, found control",
})

fault("the focus where nothing may have it, in a layer over the page and in no part", {
  steps: [{ key: "Tab" }],
  expected: { focus: null },
  right: "<div>Rows</div>",
  wrong: () => {
    const layer = document.body.appendChild(document.createElement("div"))
    layer.innerHTML = '<div popover="manual"><button>Rows</button></div>'
    ;(layer.firstChild as HTMLElement).showPopover()
  },
  said: "focus: expected nothing, found something that is no part",
})

// As a dialog whose first field has the focus instead of the dialog itself.
fault("the focus on another part of the contract inside the one that should have it", {
  steps: [{ key: "Tab" }],
  expected: { focus: "panel" },
  right: `<div data-part="panel" tabindex="0">${button()}</div>`,
  wrong: `<div data-part="panel">${button()}</div>`,
  said: "focus: expected panel, found control",
})

test("the runner reports the focus on another component inside the part that should have it", async ({
  run,
}) => {
  const inside = (tabindex: string) =>
    `<div data-part="panel" ${tabindex}><div data-use="field">${button()}</div></div>`
  const more = { do: [{ key: "Tab" }] }
  expect(await run(inside('tabindex="0"'), { focus: "panel" }, more)).toEqual([])
  expect(await run(inside(""), { focus: "panel" }, more)).toEqual([
    "focus: expected panel, found field.control",
  ])
  expect(await run(inside(""), { focus: "field.control" }, more)).toEqual([])
  expect(await run(inside('tabindex="0"'), { focus: "field.control" }, more)).toEqual([
    "focus: expected field.control, found panel",
  ])
})

// As a dialog that gives the focus to an element around its title. That one belongs to neither of the two.
test("the runner reports the focus on something between two parts, unless it stands around all of them", async ({
  run,
}) => {
  const card = (around: string, beside: string) =>
    `<div data-part="panel"><div tabindex="0">${around}</div>${beside}</div>`
  const parts = [box("control", "", "Title"), box("row/one", "", "Rows")] as const
  const more = { do: [{ key: "Tab" }] }
  const between = card(parts[0], parts[1])
  expect(await run(between, { focus: "panel" }, more)).toEqual([
    "focus: expected panel, found something inside panel",
  ])
  expect(await run(between, { focus: "control" }, more)).toEqual([
    "focus: expected control, found something inside panel",
  ])
  expect(await run(between, { events: [] }, { do: [{ focus: "panel" }] })).toEqual([
    'step {"focus":"panel"}: panel cannot take the focus',
  ])
  expect(await run(card(parts.join(""), ""), { focus: "panel" }, more)).toEqual([])
})

test("a part has the focus of what it brought along, whatever that calls its own parts", async ({ run }) => {
  for (const part of ["control", "button"]) {
    const build = `${button()}<div data-part="panel"><button data-part="${part}">Close</button></div>`
    expect(await run(build, { focus: "panel" }, { do: [{ key: "Tab" }, { key: "Tab" }] })).toEqual([])
  }
})

for (const [how, panel] of [
  ["is not there", ""],
  ["has no place", box("panel", "display: none", "Rows")],
  ["is hidden", box("panel", "visibility: hidden", "Rows")],
  ["has no opacity", box("panel", "opacity: 0", "Rows")],
  ["stands in something without opacity", `<div style="opacity: 0">${box("panel", "", "Rows")}</div>`],
  [
    "has only content without opacity",
    box("panel", "", '<i style="opacity: 0">Rows</i><i style="opacity: 0">More</i>'),
  ],
  ["lies outside the window", box("panel", "position: fixed; top: 900px", "Rows")],
  [
    "is cut off",
    `<div style="height: 10px; overflow: hidden"><div style="height: 20px"></div>${box("panel", "", "Rows")}</div>`,
  ],
  [
    "is a text for screen readers alone",
    box("panel", "position: absolute; width: 1px; height: 1px; clip-path: inset(50%)", "Rows"),
  ],
] as const)
  fault(`a part that is visible, where the right one ${how}`, {
    expected: { visible: { control: true, panel: false } },
    right: button() + panel,
    wrong: button() + box("panel", "", "Rows"),
    said: "visible: panel: expected false, found true",
  })

test("a part is visible that hides one content but draws another, or draws nothing at all", async ({
  run,
}) => {
  const mark = '<i style="opacity: 0">Mark</i>'
  const nothing = "height: 0; overflow: hidden"
  for (const panel of [
    box("panel", "background: black", mark),
    box("panel", "", `${mark}<span>Rows</span>`),
    // A press area.
    box("panel", "width: 24px; height: 24px"),
    // What lies over the page is not cut off by what it stands in.
    `<div style="${nothing}">${box("panel", "position: fixed; top: 0", "Rows")}</div>`,
    `<div style="position: relative"><div style="${nothing}">${box("panel", "position: absolute", "Rows")}</div></div>`,
  ])
    expect(await run(panel, { visible: { panel: true } }), panel).toEqual([])
})

fault("the role", {
  expected: { access: { role: "button" } },
  right: button(),
  wrong: '<a data-part="control" href="#rows">Copy path</a>',
  said: 'access: role: expected "button", found "link"',
})

fault("a role that no contract has a word for, where none is expected", {
  expected: { access: { role: "none" } },
  right: '<p data-part="control">Rows</p>',
  wrong: '<main data-part="control">Rows</main>',
  said: 'access: role: expected "none", found "main"',
})

fault("the name", {
  expected: { access: { role: "button", name: "Copy path" } },
  right: button(),
  wrong: button('aria-label="Copy"'),
  said: 'access: name: expected "Copy path", found "Copy"',
})

fault("the description, here of a single part", {
  expected: { accessOf: { control: { description: "It is copied." } } },
  right: `${button('aria-describedby="more"')}<span id="more">It is copied.</span>`,
  wrong: `${button()}<span id="more">It is copied.</span>`,
  said: 'accessOf: control: description: expected "It is copied.", found nothing',
})

fault("a state", {
  expected: { access: { disabled: true } },
  right: button("disabled"),
  wrong: button(),
  said: "access: disabled: expected true, found false",
})

fault("a state that a screen reader does not get at all", {
  expected: { access: { pressed: false } },
  right: button('aria-pressed="false"'),
  wrong: button(),
  said: "access: pressed: expected false, found nothing",
})

fault("the value", {
  expected: { access: { value: "Compact" } },
  right: '<input data-part="control" value="Compact">',
  wrong: '<input data-part="control" value="Wide">',
  said: 'access: value: expected "Compact", found "Wide"',
})

fault("a component that is not announced", {
  expected: { access: { role: "button" } },
  right: button(),
  wrong: button('aria-hidden="true"'),
  said: 'access: role: expected "button", found nothing',
})

fault("an announcement", {
  steps: [press],
  expected: { announced: ["Copied"] },
  right: (root) => {
    root.innerHTML = '<button data-part="control">Go</button><p role="status"></p>'
    root.onclick = () => (root.querySelector("p")!.textContent = "Copied")
  },
  wrong: (root) => {
    root.innerHTML = '<button data-part="control">Go</button><p role="status"></p>'
    root.onclick = () => (root.querySelector("p")!.textContent = "Copied twice")
  },
  said: 'announced: expected ["Copied"], found ["Copied twice"]',
})

fault("the selected text", {
  steps: [{ focus: "control" }],
  expected: { selection: "path" },
  right: (root) => {
    root.innerHTML = '<input data-part="control" value="the path">'
    root.addEventListener("focusin", () => (root.firstChild as HTMLInputElement).setSelectionRange(4, 8))
  },
  wrong: (root) => {
    root.innerHTML = '<input data-part="control" value="the path">'
    root.addEventListener("focusin", () => (root.firstChild as HTMLInputElement).setSelectionRange(0, 3))
  },
  said: 'selection: expected "path", found "the"',
})

fault("a size", {
  expected: { size: { control: { width: 100, height: 48 } } },
  // It may differ by 0.5.
  right: box("control", "width: 100.5px; height: 48px"),
  wrong: box("control", "width: 101px; height: 48px"),
  said: "size: control: width: expected 100, found 101",
})

for (const [relation, right, wrong] of [
  ["above", "0, -48px", "0, -47px"],
  ["below", "0, 48px", "0, 47px"],
  ["before", "-100px, 0", "-99px, 0"],
  ["after", "100px, 0", "99px, 0"],
] as const) {
  const size = "position: fixed; top: 300px; left: 300px; width: 100px; height: 48px"
  const at = (offset: string) =>
    box("control", size) + box("panel", `${size}; transform: translate(${offset})`)
  test(`the runner reports the place ${relation}`, async ({ run }) => {
    const expected: Expectation = { place: [["panel", relation, "control"]] }
    expect(await run(at(right), expected)).toEqual([])
    const [said, ...others] = await run(at(wrong), expected)
    expect(said).toContain(`place: expected panel ${relation} control, found panel at `)
    expect(others).toEqual([])
  })
}

const corner = "position: fixed; top: 10px; left: 10px; width: 100px"
fault("the place inside", {
  expected: { place: [["panel", "inside", "control"]] },
  right: box("control", corner, box("panel", "height: 9px")),
  wrong: box("control", corner, box("panel", "height: 9px; width: 102px")),
  said: "place: expected panel inside control, found panel at 10, 10 to 112, 19 and control at 10, 10 to 110, 19",
})

test("before and after follow the direction of the text", async ({ run }) => {
  const row = (direction: string) =>
    `<div dir="rtl" style="display: flex; flex-direction: ${direction}">${box("panel", "", "Rows")}${box("control", "", "Go")}</div>`
  const expected: Expectation = { place: [["panel", "before", "control"]] }
  expect(await run(row("row"), expected)).toEqual([])
  expect(await run(row("row-reverse"), expected)).toHaveLength(1)
})

test("the runner reports a movement that goes on, and one that is missing", async ({ run }) => {
  const loop = { with: { loops: true } }
  expect(await run(button(), { moving: false })).toEqual([])
  expect(await run(button(), { moving: false }, loop)).toEqual(["moving: expected false, found true"])
  expect(await run(button(), { moving: true }, loop)).toEqual([])
  expect(await run(button(), { moving: true })).toEqual(["moving: expected true, found false"])
})

test("the runner reports a part that is not there", async ({ run }) => {
  expect(
    await run(button(), {
      focus: "panel",
      visible: { panel: true },
      accessOf: { panel: { role: "button" } },
      size: { panel: { width: 10 } },
      place: [["panel", "below", "control"]],
    }),
  ).toEqual([
    "focus: expected panel, found nothing",
    "visible: panel: expected true, found false",
    "accessOf: panel: there is no such part on the page",
    "size: panel: there is no such part on the page",
    "place: expected panel below control: there is no part panel on the page",
  ])
})

// The schema refuses such a key today. One that is new there must not pass unread.
test("the runner reports a key that it does not know", async ({ run }) => {
  const expected = {
    size: { control: { depth: 3 } },
    access: { colour: "red" },
    colour: "red",
  } as unknown as Expectation
  expect(await run(button(), expected, { orientation: "landscape" } as object)).toEqual([
    "the runner does not know the key orientation of a case",
    'access: colour: expected "red", found nothing',
    "size: control: depth: the runner does not know this key",
    "colour: the runner does not know this key",
  ])
})

test("the runner reports an error of the component: at its start, in a step and at its end", async ({
  run,
}) => {
  const broken: Build = () => {
    throw new Error("no such icon")
  }
  expect(await run(broken, { moving: false })).toEqual(["it breaks down: no such icon"])

  const pressed: Build = (root) => {
    root.innerHTML = '<button data-part="control">Go</button>'
    root.onclick = () => {
      throw new Error("no such row")
    }
  }
  expect(await run(pressed, { moving: false }, { do: [press] })).toEqual(["it breaks down: no such row"])

  const leaving: Build = () => () => {
    throw new Error("nothing to stop")
  }
  expect(await run(leaving, { moving: false })).toEqual([
    "it breaks down when it is taken away: nothing to stop",
  ])
})

test("the runner reports a timer that the component leaves behind when it goes", async ({ run }) => {
  const stopped: Build = () => {
    const [timer, ticks] = [setTimeout(() => {}, 4000), setInterval(() => {}, 1000)]
    return () => {
      clearTimeout(timer)
      clearInterval(ticks)
    }
  }
  expect(await run(stopped, { moving: false })).toEqual([])
  const said = ["a timer still runs when it has been taken away"]
  const once: Build = () => void setTimeout(() => {}, 4000)
  expect(await run(once, { moving: false })).toEqual(said)
  const again: Build = () => void setInterval(() => {}, 1000)
  expect(await run(again, { moving: false })).toEqual(said)
  // One that runs out before the end of the case is not left behind.
  expect(await run(once, { moving: false }, { do: [{ wait: 4000 }] })).toEqual([])
})

test("the runner reports a component that still asks for frames when it is gone", async ({ run }) => {
  const last: Build = () => () => void requestAnimationFrame(() => {})
  expect(await run(last, { moving: false })).toEqual([])
  const forever: Build = () => () =>
    void requestAnimationFrame(function frame() {
      requestAnimationFrame(frame)
    })
  expect(await run(forever, { moving: false })).toEqual([
    "it still asks for frames when it has been taken away",
  ])
})

test("the runner reports a fixture that nobody has written", async ({ run }) => {
  expect(await run(button(), { moving: false }, { fixture: "in-a-form" })).toEqual([
    "Trial has no fixture in-a-form here",
  ])
})
