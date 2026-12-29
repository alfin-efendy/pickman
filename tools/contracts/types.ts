// A contract and a gallery file as types, once design/component.schema.json has passed them.
// The words of the schema say what each field means; they are not repeated here.

export const PLATFORMS = ["web", "flutter", "egui"] as const
export type Platform = (typeof PLATFORMS)[number]

/** The reason of a platform that will come. Any other reason means that it never exists there. */
export const NOT_BUILT_YET = "Not built yet."

/** `{color.primary.fill}`: a token by its name, or a group such as `{text.label}` or `{motion.spring.press}`. */
export type TokenReference = `{${string}}`

/** A map along one axis: `{ variant: { primary: 1, ghost: 0 } }`. It has one key, the axis. */
export type AxisMap<End> = { [axis: string]: { [entry: string]: End | AxisMap<End> } }

/** What stands at the end of a value: a number in px, a token, or `none`. */
export type ValueEnd = number | "none" | TokenReference
/** `branches()` in value.ts lists what it holds. */
export type Value = ValueEnd | AxisMap<ValueEnd>
/** Yes or no, or a map as in `Value`. */
export type Flag = boolean | AxisMap<boolean>

export type OptionType =
  | "boolean"
  | "string"
  | "number"
  | "enum"
  | "icon"
  | "content"
  | "entry"
  | "list"
  | "group"
  | "event"
  | "target"

export type Options = { [name: string]: Option }

export type Option = {
  type: OptionType
  /** Always there for an `enum`. */
  values?: string[]
  default?: boolean | string | number | null
  required?: boolean | "outsideField"
  event?: string
  /** Only of a `list`: its kinds of entries, or the name of the list whose kinds it shares. */
  entries?: string | { [kind: string]: Options }
  /** Only of a `group`. */
  fields?: Options
  only?: Platform[]
  about?: string
}

/** The properties of a part that take a colour. */
export const COLOR_PROPERTIES = ["fill", "line", "ring", "color"] as const
/** The properties of a part that take a number without a unit. */
export const SHARE_PROPERTIES = ["opacity", "scale"] as const
/** The properties of a part that take a number in px. */
export const LENGTH_PROPERTIES = [
  "width",
  "height",
  "minWidth",
  "maxWidth",
  "maxHeight",
  "size",
  "paddingX",
  "paddingY",
  "paddingStart",
  "paddingEnd",
  "gap",
  "offset",
  "radius",
  "lineWidth",
  "ringWidth",
  "ringGap",
] as const

export type ValueProperty =
  | (typeof COLOR_PROPERTIES)[number]
  | (typeof SHARE_PROPERTIES)[number]
  | (typeof LENGTH_PROPERTIES)[number]
  | "text"
  | "shadow"

export type Part = { about?: string; on?: string; underline?: Flag } & { [property in ValueProperty]?: Value }

export type ContractNumber = {
  value: number
  unit?: "px" | "ms" | "px/s" | "share"
  about: string
  only?: Platform[]
}

/**
 * A movement. In a loop the curve runs once between two of its values, so the pulse of a Spinner
 * is one movement through 1, 0.4 and 1.
 */
export type Motion = {
  what: string
  when: string
  if?: { [option: string]: unknown }
  only?: Platform[]
  unit?: "px" | "share"
  from?: number
  to?: number
  values?: number[]
  at?: number[]
  follows?: string
  spring?: TokenReference | { stiffness: number; damping: number; mass: number }
  duration?: TokenReference | number
  curve?: TokenReference | "linear"
  delay?: number
  loop?: boolean
  reduced?: "jump" | "keep" | "pulse"
}

/** A role, or a map along one option or along `entry`. */
export type RoleValue = string | AxisMap<string>

export type AccessPart = { role: RoleValue; name?: string; states?: string[] }
export type Access = {
  role: RoleValue
  name?: string | string[]
  states?: string[]
  press?: Value
  parts?: { [part: string]: AccessPart }
}

export type Fixture = { about: string; uses: { [use: string]: string } }

export type AccessState =
  "checked" | "mixed" | "pressed" | "selected" | "expanded" | "disabled" | "busy" | "invalid" | "required"

export type AccessTree = {
  role?: string
  name?: string
  description?: string
  value?: string
  level?: number
} & { [state in AccessState]?: boolean }

/** One step. Exactly one of the keys is there. */
export type Step = {
  focus?: string
  press?: string
  hold?: { part: string; ms: number }
  hover?: string
  key?: string
  type?: string
  set?: { [option: string]: unknown }
  wait?: number
}

export type Expectation = {
  options?: { [option: string]: unknown }
  events?: ([string] | [string, unknown])[]
  focus?: string | null
  visible?: { [part: string]: boolean }
  access?: AccessTree
  accessOf?: { [part: string]: AccessTree }
  announced?: string[]
  selection?: string
  size?: { [part: string]: { width?: number; height?: number } }
  place?: [string, "above" | "below" | "before" | "after" | "inside", string][]
  moving?: boolean
}

export type WindowSize = { width: number; height: number }

export type Case = {
  it: string
  with?: { [option: string]: unknown }
  fixture?: string
  window?: WindowSize
  motion?: "reduced"
  textScale?: number
  do: Step[]
  expect: Expectation
  only?: Platform[]
}

export type Contract = {
  $schema?: string
  name: string
  use: string
  insteadOf?: { [component: string]: string }
  wording?: string[]
  platforms: { [platform in Platform]: true | string }
  options: Options
  events?: { [event: string]: string }
  parts: { [part: string]: Part }
  numbers?: { [name: string]: ContractNumber }
  motion?: Motion[]
  keys?: { key: string; does: string; only?: Platform[] }[]
  access: Access
  fixtures?: { [name: string]: Fixture }
  cases: Case[]
  differences?: { [platform in Platform]?: string[] }
}

/** One example of a gallery page. */
export type Example = {
  /** In lower case with hyphens. Two examples share a name only when no platform shows both. */
  name: string
  with?: { [option: string]: unknown }
  fixture?: string
  do?: Step[]
  window?: WindowSize
  textScale?: number
  /** It moves for ever. */
  moves?: boolean
  only?: Platform[]
}

/** `design/gallery/<component>.json`. Its first example is also the one of the documentation page. */
export type Gallery = { examples: Example[] }

/** Whether the code of the component stands on that platform. */
export const isBuilt = (contract: Contract, platform: Platform): boolean =>
  contract.platforms[platform] === true

/** The platforms the component exists on, or will: every one without a reason of its own. */
export const platformsOf = (contract: Contract): Platform[] =>
  PLATFORMS.filter(
    (platform) => isBuilt(contract, platform) || contract.platforms[platform] === NOT_BUILT_YET,
  )
