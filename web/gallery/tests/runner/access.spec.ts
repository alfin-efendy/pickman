// One test for each row of the two tables in section 8 of components.md: from what the browser tells a
// screen reader, the runner reads the names of the contracts, and no other.

import type { AccessTree } from "../../../../tools/contracts/types"
import { expect, test, type Build } from "./trial/trial"

test.describe.configure({ mode: "parallel" })

/**
 * Each entry is an element, what a case may expect of it, and what it may not. The first element is the
 * part, unless another one says that it is.
 */
type Row = [element: string, right: AccessTree, ...wrong: AccessTree[]]

const row = (name: string, ...elements: Row[]) =>
  test(name, async ({ run }) => {
    for (const [element, right, ...wrong] of elements) {
      const build = element.includes("data-part") ? element : element.replace(/^<\w+/, '$& data-part="panel"')
      expect(await run(build, { access: right }), element).toEqual([])
      expect(await run(build, { accessOf: { panel: right } }), element).toEqual([])
      for (const access of wrong)
        expect(await run(build, { access }), `${element} ${JSON.stringify(access)}`).toHaveLength(1)
    }
  })

test.describe("the runner reads the role", () => {
  row(
    "button",
    [
      "<button>It</button>",
      { role: "button", name: "It" },
      { role: "link" },
      { role: "combobox" },
      { role: "none" },
      { role: "separator" },
    ],
    ['<div role="button" tabindex="0">It</div>', { role: "button" }],
  )
  row("link", ['<a href="#it">It</a>', { role: "link", name: "It" }, { role: "button" }])
  row(
    "switch",
    [
      '<button role="switch" aria-checked="true" aria-label="It"></button>',
      { role: "switch", checked: true, name: "It" },
      { role: "checkbox" },
      { checked: false },
    ],
    [
      '<button role="switch" aria-checked="false"></button>',
      { role: "switch", checked: false },
      { checked: true },
    ],
  )
  row(
    "checkbox",
    ['<input type="checkbox" checked>', { role: "checkbox", checked: true, mixed: false }, { mixed: true }],
    ['<input type="checkbox">', { role: "checkbox", checked: false, mixed: false }, { role: "switch" }],
    [
      '<div role="checkbox" aria-checked="mixed">It</div>',
      { role: "checkbox", mixed: true, checked: false },
      { mixed: false },
      { checked: true },
    ],
  )
  row(
    "radio, radiogroup",
    ['<input type="radio" checked>', { role: "radio", checked: true }, { role: "checkbox" }],
    [
      '<div role="radiogroup" aria-label="It"><input type="radio"></div>',
      { role: "radiogroup", name: "It" },
      { role: "group" },
    ],
  )
  row(
    "group",
    [
      '<div role="group" aria-label="It"><button>One</button></div>',
      { role: "group", name: "It" },
      { role: "radiogroup" },
    ],
    // A text alone is no group.
    ["<div>It</div>", { role: "none", name: "It" }, { role: "group" }],
  )
  row(
    "tablist, tab, tabpanel",
    [
      '<div role="tablist"><button role="tab" aria-selected="true">It</button></div>',
      { role: "tablist" },
      { role: "tabpanel" },
    ],
    [
      '<button role="tab" aria-selected="true">It</button>',
      { role: "tab", selected: true },
      { role: "button" },
    ],
    ['<div role="tabpanel" aria-label="It">Rows</div>', { role: "tabpanel", name: "It" }, { role: "tab" }],
  )
  row(
    "textbox",
    ['<input value="a path">', { role: "textbox", value: "a path" }, { role: "combobox" }, { value: "a" }],
    ["<textarea>a path</textarea>", { role: "textbox", value: "a path" }, { role: "none" }],
    ['<input type="password" value="key">', { role: "textbox" }, { role: "none" }],
  )
  row(
    "combobox",
    [
      '<button role="combobox" aria-expanded="false" aria-label="It">Compact</button>',
      { role: "combobox", expanded: false, value: "Compact", name: "It" },
      { role: "button" },
      { expanded: true },
    ],
    [
      '<input role="combobox" aria-expanded="true" value="Com">',
      { role: "combobox", value: "Com" },
      { role: "textbox" },
    ],
  )
  row(
    "listbox, option",
    ['<div role="listbox"><div role="option">It</div></div>', { role: "listbox" }, { role: "menu" }],
    [
      '<div role="listbox"><div data-part="panel" role="option" aria-selected="true">It</div></div>',
      { role: "option", selected: true, name: "It" },
      { role: "menuitem" },
    ],
  )
  row(
    "dialog, alertdialog",
    ['<dialog open aria-label="It">Rows</dialog>', { role: "dialog", name: "It" }, { role: "alertdialog" }],
    ['<div role="alertdialog" aria-label="It">Rows</div>', { role: "alertdialog" }, { role: "dialog" }],
  )
  row(
    "menu, menuitem, menuitemcheckbox, menuitemradio",
    ['<div role="menu"><div role="menuitem">It</div></div>', { role: "menu" }, { role: "listbox" }],
    ['<div role="menuitem">It</div>', { role: "menuitem", name: "It" }, { role: "option" }],
    [
      '<div role="menuitemcheckbox" aria-checked="true">It</div>',
      { role: "menuitemcheckbox", checked: true },
      { role: "menuitemradio" },
    ],
    [
      '<div role="menuitemradio" aria-checked="false">It</div>',
      { role: "menuitemradio", checked: false },
      { role: "menuitemcheckbox" },
    ],
  )
  row("tooltip", ['<div role="tooltip">It</div>', { role: "tooltip", name: "It" }, { role: "none" }])
  row(
    "status, alert",
    ['<div role="status" aria-label="It"></div>', { role: "status", name: "It" }, { role: "alert" }],
    ['<div role="alert">It</div>', { role: "alert" }, { role: "status" }, { role: "none" }],
  )
  row("separator", ["<hr>", { role: "separator" }, { role: "none" }])
  row("heading", ["<h2>It</h2>", { role: "heading", level: 2, name: "It" }, { level: 1 }, { role: "none" }])
  row(
    "none, for what is announced without a role",
    ["<p>It</p>", { role: "none", name: "It" }, { name: "Else" }],
    ["<label>It</label>", { role: "none", name: "It" }],
    ["<code>It</code>", { role: "none", name: "It" }],
    ['<button aria-hidden="true">It</button>', { role: "none" }, { role: "button" }, { name: "It" }],
  )
})

test.describe("the runner reads", () => {
  row("name, the accessible name", [
    '<button aria-label="Copy path">Copy</button>',
    { name: "Copy path" },
    { name: "Copy" },
  ])
  row("description, also of two parts", [
    '<button aria-describedby="one two">It</button><i id="one">It is copied.</i><i id="two">At once.</i>',
    { role: "button", description: "It is copied. At once." },
    { description: "It is copied." },
  ])
  row(
    "pressed",
    ['<button aria-pressed="true">It</button>', { pressed: true }, { pressed: false }],
    ['<button aria-pressed="false">It</button>', { pressed: false }, { pressed: true }],
  )
  row(
    "busy",
    ['<button aria-busy="true">It</button>', { busy: true }, { busy: false }],
    ["<button>It</button>", { busy: false }, { busy: true }],
  )
  row(
    "invalid",
    ['<input aria-invalid="true">', { invalid: true }, { invalid: false }],
    ["<input>", { invalid: false }, { invalid: true }],
  )
  row(
    "required",
    ['<input aria-required="true">', { required: true }, { required: false }],
    ["<input>", { required: false }, { required: true }],
  )
  row(
    "disabled, selected and expanded, which have the same names",
    ["<button disabled>It</button>", { disabled: true }, { disabled: false }],
    [
      "<button>It</button>",
      { disabled: false },
      { disabled: true },
      { selected: false },
      { expanded: false },
    ],
  )

  test("announced by itself, a live region", async ({ run }) => {
    const told = async (region: string, change: string) => {
      const build = `(root) => {
        root.innerHTML = '<button data-part="control">Go</button><section>${region}</section>'
        root.onclick = () => { const region = root.querySelector("section > *"); ${change} }
      }`
      const faults = async (announced: string[]) =>
        await run(build as Build, { announced }, { do: [{ press: "control" }] })
      return faults
    }
    const says = 'region.innerHTML = "<b>Copied</b> twice"'
    for (const region of [
      '<p role="status"></p>',
      '<p role="alert"></p>',
      '<p aria-live="polite"></p>',
      "<output></output>",
    ]) {
      expect(await (await told(region, says))(["Copied twice"]), region).toEqual([])
      expect(await (await told(region, says))([]), region).toHaveLength(1)
    }
    for (const region of ["<p></p>", '<p aria-live="off"></p>', '<p role="status" aria-hidden="true"></p>'])
      expect(await (await told(region, says))([]), region).toEqual([])
    // What stood there from the start is said again only as a whole.
    const status = '<p role="status">Copied</p>'
    expect(await (await told(status, "region.append(' twice')"))(["Copied twice"])).toEqual([])
    expect(await (await told(status, "region.className = 'new'"))([])).toEqual([])
    // Of a list of messages only the new one is said.
    const list = '<div aria-live="polite"><p>Copied</p></div>'
    const more = `region.insertAdjacentHTML("beforeend", "<p role=status>Gone</p>")`
    expect(await (await told(list, more))(["Gone"])).toEqual([])
    // A region that comes with its text says nothing, unless it interrupts.
    const comes = (role: string) => `root.insertAdjacentHTML("beforeend", "<p role=${role}>Copied</p>")`
    expect(await (await told("<p></p>", comes("status")))([])).toEqual([])
    expect(await (await told("<p></p>", comes("alert")))(["Copied"])).toEqual([])
  })
})

test("the role of the contract counts before others, and what stands in another component never", async ({
  run,
}) => {
  const more = { field: '<button aria-label="Of the field">Go</button>' }
  const name = { role: "button", name: "It" } as const
  expect(await run('<h2>Rows</h2><button aria-label="It"></button>', { access: name }, more)).toEqual([])
  expect(await run("<p>Rows</p>", { access: name }, more)).toEqual([
    'access: role: expected "button", found nothing',
    'access: name: expected "It", found "Rows"',
  ])
})

test("a part that has a role of its own in the contract does not stand for the component", async ({
  run,
}) => {
  const rows = '<div data-part="row/large" role="button">Large</div>'
  const access = { role: "button", name: "Rows" } as const
  expect(await run(`<button data-part="control" aria-label="Rows">${rows}</button>`, { access })).toEqual([])
  expect(await run(`<div data-part="control">${rows}</div>`, { access: { role: "button" } })).toEqual([
    'access: role: expected "button", found nothing',
  ])
  // The part itself is still found by its own name.
  const accessOf = { "row/large": { role: "button", name: "Large" } } as const
  expect(await run(`<div data-part="control">${rows}</div>`, { accessOf })).toEqual([])
})

test("a part is announced as the one element in it, unless that is a part of its own", async ({ run }) => {
  const accessOf = { panel: { role: "button" } } as const
  expect(await run('<div data-part="panel"><button>Go</button></div>', { accessOf })).toEqual([])
  // Of several it is none, in a box that the browser leaves out as well.
  for (const style of ["", ' style="display: inline-flex"'])
    expect(
      await run(`<span data-part="panel"${style}><button>Go</button><button>Stop</button></span>`, {
        accessOf: { panel: { role: "button", name: "Go" } },
      }),
    ).toEqual([
      'accessOf: panel: role: expected "button", found nothing',
      'accessOf: panel: name: expected "Go", found nothing',
    ])
  const own = '<div data-part="panel"><button data-part="control">Go</button></div>'
  expect(await run(own, { accessOf })).toEqual(['accessOf: panel: role: expected "button", found nothing'])
  const brought = '<div data-part="panel"><button data-part="button">Go</button></div>'
  expect(await run(brought, { accessOf })).toEqual([])
})

test("a part that is no element of its own for a screen reader has the text that stands in it", async ({
  run,
}) => {
  // The browser leaves a box out that only holds others.
  const box = '<span data-part="panel" style="display: inline-flex"><span><b>0 events</b></span></span>'
  const accessOf = (name: string) => ({ accessOf: { panel: { role: "none", name } as const } })
  expect(await run(box, accessOf("0 events"))).toEqual([])
  expect(await run(box, accessOf("1 event"))).toEqual([
    'accessOf: panel: name: expected "1 event", found "0 events"',
  ])
  const silent = box.replace("<span data-part", '<span aria-hidden="true" data-part')
  expect(await run(silent, accessOf("0 events"))).toEqual([
    'accessOf: panel: name: expected "0 events", found nothing',
  ])
})
