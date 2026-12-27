import { describe, expect, test } from "bun:test"

import everyForm from "../../../tools/contracts/test/every-form.json"
import type { Contract, Options } from "../../../tools/contracts/types"
import { changing, handlersOf, withEvents, type Values } from "./options"

const menu = everyForm as unknown as Contract

type Entry = { [name: string]: (...value: unknown[]) => void }

/** The value of an option with its functions, and what they tell. */
function given(name: string, value: unknown, contract = menu) {
  const told: unknown[][] = []
  const made = withEvents(contract, contract.options[name]!, value, (...event) => void told.push(event))
  return { made: made as Entry[] & Entry, told }
}

const tabs = (items: Options): Contract => ({
  ...menu,
  options: { items: { type: "list", entries: { item: items } } },
  access: { role: "tablist", parts: { tab: { role: "tab", name: "label" } } },
})

describe("the events of a component", () => {
  test("are told by their names, with the value if they have one", () => {
    const told: unknown[][] = []
    const handlers = handlersOf(menu, (...event) => void told.push(event)) as Entry
    expect(Object.keys(handlers).sort()).toEqual(["onPressedChange", "onSubmit", "onValueChange"])
    handlers["onSubmit"]!()
    handlers["onValueChange"]!("wide")
    expect(told).toEqual([["onSubmit"], ["onValueChange", "wide"]])
  })

  test("belong to the options that it changes, but not to those of another platform", () => {
    expect(changing(menu)).toEqual(["value", "pressed"])
    const elsewhere = { ...menu.options["pressed"]!, only: ["flutter" as const] }
    expect(changing({ ...menu, options: { ...menu.options, pressed: elsewhere } })).toEqual(["value"])
  })
})

describe("the events inside an option", () => {
  test("carry the row of a menu, which has its label in lower case with hyphens", () => {
    const { made, told } = given("items", [{ kind: "action", label: "Copy path…" }, { kind: "separator" }])
    made[0]!["onPress"]!()
    expect(told).toEqual([["row/copy-path.onPress"]])
    expect(made[1]).toEqual({ kind: "separator" } as never)
  })

  test("carry the row that was pressed in a group of rows", () => {
    const options = [
      { value: "compact", label: "Compact" },
      { value: "wide", label: "Very wide" },
    ]
    const { made, told } = given("items", [{ kind: "radio", value: "compact", options }])
    made[0]!["onValueChange"]!("wide")
    expect(told).toEqual([["row/very-wide.onValueChange", "wide"]])
  })

  test("are there in a list inside a list too", () => {
    const share = { kind: "submenu", label: "Share", items: [{ kind: "action", label: "Copy link" }] }
    const { made, told } = given("items", [share])
    ;(made[0]!["items"] as unknown as Entry[])[0]!["onPress"]!()
    expect(told).toEqual([["row/copy-link.onPress"]])
  })

  test("carry the value of an entry in a list with one kind", () => {
    const contract = tabs({
      value: { type: "string" },
      label: { type: "string" },
      onPress: { type: "event" },
    })
    const { made, told } = given("items", [{ value: "gpt-5.1", label: "Newest" }], contract)
    made[0]!["onPress"]!()
    expect(told).toEqual([["tab/gpt-5.1.onPress"]])
  })

  test("carry no part in a group of values", () => {
    const { made, told } = given("undo", { label: "Undo" })
    made["onPress"]!()
    expect(told).toEqual([["onPress"]])
  })

  test("leave what the application gave as it was", () => {
    const items: Values[] = [{ kind: "action", label: "Copy" }]
    given("items", items)
    expect(items).toEqual([{ kind: "action", label: "Copy" }])
    expect(given("label", "File").made as unknown).toBe("File")
  })
})
