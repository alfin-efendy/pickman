// What a screen reader gets, in the words of the contracts. The two tables stand in section 8 of
// docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md.
//
// It is read from the tree that Chromium itself hands to a screen reader. Firefox and WebKit show
// theirs to nobody, so a case that asks for it can only be tried in Chromium.

import type { CDPSession, Page } from "@playwright/test"

import type { AccessTree, Contract } from "../../../../tools/contracts/types"
import type { Stage } from "./page"

/** The page of the runner puts it there. */
declare const stage: Stage

/** What a screen reader gets of one element. What it does not get at all is undefined. */
export type Access = { [key in keyof AccessTree as key]: AccessTree[key] | undefined }

export type Tree = {
  /** The element that stands for the component: the first with one of these roles, else the first with any. */
  ofComponent: (roles: string[]) => Promise<Access | undefined>
  ofPart: (name: string) => Promise<Access | undefined>
}

type Nodes = Awaited<ReturnType<typeof getNodes>>
type AxNode = Nodes[number]
type DomNode = Awaited<ReturnType<typeof getDocument>>

const getNodes = async (session: CDPSession) => (await session.send("Accessibility.getFullAXTree")).nodes
const getDocument = async (session: CDPSession) =>
  (await session.send("DOM.getDocument", { depth: -1, pierce: true })).root

/** What the browser calls an element that a screen reader announces by its text alone. */
const WITHOUT_ROLE = new Set([
  "none",
  "generic",
  "paragraph",
  "LabelText",
  "strong",
  "emphasis",
  "code",
  "StaticText",
  "InlineTextBox",
  "LineBreak",
])

const roleOf = (node: AxNode): string | undefined => {
  const role = String(node.role?.value ?? "none")
  return WITHOUT_ROLE.has(role) ? undefined : role
}

const attributeOf = (node: DomNode, name: string): string | undefined => {
  const at = (node.attributes ?? []).findIndex((one, index) => index % 2 === 0 && one === name)
  return at < 0 ? undefined : node.attributes![at + 1]
}

export async function readTree(page: Page, contract: Contract): Promise<Tree> {
  const session = await page.context().newCDPSession(page)
  const announced = new Map(
    (await getNodes(session))
      .filter(({ ignored, backendDOMNodeId }) => !ignored && backendDOMNodeId !== undefined)
      .map((node) => [node.backendDOMNodeId!, node] as const),
  )

  /** The element in the page, for what the tree does not tell. */
  const textOf = async (node: AxNode): Promise<string> => {
    const { object } = await session.send("DOM.resolveNode", { backendNodeId: node.backendDOMNodeId! })
    const { result } = await session.send("Runtime.callFunctionOn", {
      objectId: object.objectId!,
      functionDeclaration: "function () { return stage.textOf(this) }",
      returnByValue: true,
    })
    return String(result.value)
  }

  /** The name of what has no role is its text. */
  const read = async (node: AxNode | undefined): Promise<Access | undefined> => {
    if (!node) return undefined
    const access = accessOf(node)
    if (access.role === undefined && access.name === undefined)
      access.name = (await textOf(node)) || undefined
    return access
  }

  return {
    async ofComponent(roles) {
      const nodes = elementsOf(await getDocument(session), contract).flatMap(({ backendNodeId }) => {
        const node = announced.get(backendNodeId)
        return node ? [node] : []
      })
      const spoken = nodes.filter((node) => roleOf(node) !== undefined)
      const withRole = spoken.find((node) => roles.includes(roleOf(node)!)) ?? spoken[0]
      if (withRole) return read(withRole)
      // Where nothing has a role, the first one with a text speaks for the component.
      for (const node of nodes) if ((await textOf(node)) !== "") return read(node)
      return undefined
    },

    async ofPart(name) {
      const { result } = await session.send("Runtime.evaluate", {
        expression: `stage.partCalled(${JSON.stringify(name)})`,
      })
      if (result.objectId === undefined) return undefined
      const { node: part } = await session.send("DOM.describeNode", { objectId: result.objectId, depth: -1 })
      const own = announced.get(part.backendNodeId)
      if (own && roleOf(own) !== undefined) return read(own)
      // The part may be a box around the one element that is announced, such as a field in its frame.
      const inside = outermost(part, contract, (node) => {
        const one = announced.get(node.backendNodeId)
        return one !== undefined && roleOf(one) !== undefined
      })
      const one = inside.length === 1 ? announced.get(inside[0]!.backendNodeId) : own
      // Of several, none speaks for the part.
      if (one || inside.length > 0) return read(one)
      // Or one that is nothing to a screen reader: the first text in it speaks for it, as for a component.
      for (const { backendNodeId } of outermost(part, contract, (node) =>
        announced.has(node.backendNodeId),
      )) {
        const plain = announced.get(backendNodeId)!
        if ((await textOf(plain)) !== "") return read(plain)
      }
      return undefined
    },
  }
}

const partOf = (node: DomNode) => attributeOf(node, "data-part")?.split("/")[0]

/**
 * The elements inside one that `holds` takes, without what stands inside them. Another component and
 * another part of the contract speak for themselves.
 */
function outermost(root: DomNode, contract: Contract, holds: (node: DomNode) => boolean): DomNode[] {
  return (root.children ?? []).flatMap((child) => {
    const isApart =
      attributeOf(child, "data-use") !== undefined || Object.hasOwn(contract.parts, partOf(child) ?? "")
    if (isApart) return []
    return holds(child) ? [child] : outermost(child, contract, holds)
  })
}

/**
 * Every element of the component under test, in the order of the page. What stands in `data-use`
 * belongs to another component, and a part with a role of its own never stands for the whole.
 */
function elementsOf(root: DomNode, contract: Contract): DomNode[] {
  if (attributeOf(root, "data-use") !== undefined) return []
  if (Object.hasOwn(contract.access.parts ?? {}, partOf(root) ?? "")) return []
  const isElement = root.nodeType === 1 && !["HTML", "HEAD", "BODY"].includes(root.nodeName)
  return [
    ...(isElement ? [root] : []),
    ...(root.children ?? []).flatMap((child) => elementsOf(child, contract)),
  ]
}

function accessOf(node: AxNode): Access {
  const told = new Map(node.properties?.map(({ name, value }) => [name as string, value.value as unknown]))
  const text = (value: { value?: unknown } | undefined) =>
    value?.value === undefined || value.value === "" ? undefined : String(value.value)
  /** Undefined where a screen reader hears nothing of it, neither yes nor no. */
  const state = (name: string, yes = "true") => (told.has(name) ? String(told.get(name)) === yes : undefined)
  const level = told.get("level")
  return {
    role: roleOf(node),
    name: text(node.name),
    description: text(node.description),
    value: text(node.value),
    level: level === undefined ? undefined : Number(level),
    checked: state("checked"),
    mixed: state("checked", "mixed"),
    pressed: state("pressed"),
    selected: state("selected"),
    expanded: state("expanded"),
    // These four are said only while they hold.
    disabled: state("disabled") ?? false,
    // Chromium writes 1 here.
    busy: Boolean(told.get("busy")),
    // A page may also say what is wrong with it, such as `spelling`.
    invalid: state("invalid", "false") === false,
    required: state("required") ?? false,
  }
}
