// `look.rs` of a component: its enums, the types of its entries, its events with the answer of
// `show`, one function for each property of a part, its numbers and its movements.

import { COLOR_PROPERTIES, type Flag, type Value } from "../../../contracts/types"
import { GENERATED_BY } from "../../types"
import {
  always,
  borrows,
  defaultOf,
  doc,
  holds,
  indent,
  kindsIn,
  named,
  pascal,
  quoted,
  rustType,
  snake,
  type Entries,
  type EnumType,
  type Event,
  type Field,
  type Model,
  type Struct,
} from "./model"
import { movementsOf, numbersOf } from "./motion"
import { flagFor, functionFor } from "./values"

function enumOf({ name, values, default: preset }: EnumType): string[] {
  const words = values.map((value) => [pascal(value), quoted(value)] as const)
  return [
    `#[derive(Clone, Copy, Debug${preset === undefined ? "" : ", Default"}, Eq, Hash, PartialEq)]`,
    `pub enum ${name} {`,
    ...values.flatMap((value) => [...(value === preset ? ["    #[default]"] : []), `    ${pascal(value)},`]),
    "}",
    "",
    `impl ${name} {`,
    `    pub const ALL: [Self; ${values.length}] = [${words.map(([word]) => `Self::${word}`).join(", ")}];`,
    "",
    "    /// Its word in the contract.",
    "    #[must_use]",
    "    pub const fn name(self) -> &'static str {",
    "        match self {",
    ...words.map(([word, text]) => `            Self::${word} => ${text},`),
    "        }",
    "    }",
    "",
    "    /// The one with that word in the contract.",
    "    #[must_use]",
    "    pub fn named(name: &str) -> Option<Self> {",
    "        Self::ALL.into_iter().find(|one| one.name() == name)",
    "    }",
    "}",
  ]
}

/** What a function takes for a field, and the value that the field then has. */
function given(field: Field): { takes: string; becomes: string } {
  const { type, rust } = field
  const [takes, value] = ((): [string, string] => {
    switch (type.is) {
      case "string":
      case "entry":
        return ["impl Into<String>", `${rust}.into()`]
      case "icon":
        return ["impl Into<IconOption<'a>>", `${rust}.into()`]
      case "content":
        return ["impl FnOnce(&mut egui::Ui) + 'a", `Box::new(${rust})`]
      default:
        return [rustType(type), rust]
    }
  })()
  return { takes, becomes: type.is === "entry" || !always(field) ? `Some(${value})` : value }
}

function structOf(struct: Struct): string[] {
  const generic = borrows(struct) ? "<'a>" : ""
  const needed = struct.fields.filter(({ option }) => option.required === true)
  const inits = struct.fields.map((field) => {
    const value = needed.includes(field) ? given(field).becomes : defaultOf(field)
    return value === field.rust ? `            ${field.rust},` : `            ${field.rust}: ${value},`
  })
  const setters = struct.fields
    .filter((field) => !needed.includes(field))
    .flatMap((field) => {
      const { takes, becomes } = given(field)
      return [
        "",
        ...(field.option.about ? doc(field.option.about) : []),
        "#[must_use]",
        `pub fn ${field.rust}(mut self, ${field.rust}: ${takes}) -> Self {`,
        `    self.${field.rust} = ${becomes};`,
        "    self",
        "}",
      ]
    })
  const isPreset = needed.length === 0
  return [
    ...(holds(struct, ["content"]) ? [] : ["#[derive(Clone, Debug)]"]),
    `pub struct ${struct.name}${generic} {`,
    ...struct.fields.flatMap((field) => [
      ...(field.option.about ? indent(doc(field.option.about)) : []),
      `    pub ${field.rust}: ${always(field) ? rustType(field.type) : `Option<${rustType(field.type)}>`},`,
    ]),
    "}",
    "",
    `impl${generic} ${struct.name}${generic} {`,
    "    #[must_use]",
    `    pub fn new(${needed.map((field) => `${field.rust}: ${given(field).takes}`).join(", ")}) -> Self {`,
    "        Self {",
    ...inits,
    "        }",
    "    }",
    ...indent(setters),
    "}",
    ...(isPreset
      ? [
          "",
          `impl${generic} Default for ${struct.name}${generic} {`,
          "    fn default() -> Self {",
          "        Self::new()",
          "    }",
          "}",
        ]
      : []),
  ]
}

const kindName = (model: Model) => `${model.name}EntryKind`

/** The entries of several kinds: an enum of their structs. */
function entriesOf(model: Model, entries: Entries): string[] {
  const type = named(entries)
  const generic = borrows(entries) ? "<'a>" : ""
  const conversions = entries.kinds.flatMap(({ kind, struct }) =>
    struct
      ? [
          "",
          `impl${generic} From<${named(struct)}> for ${type} {`,
          `    fn from(entry: ${named(struct)}) -> Self {`,
          `        Self::${pascal(kind)}(entry)`,
          "    }",
          "}",
        ]
      : [],
  )
  return [
    ...(holds(entries, ["content"]) ? [] : ["#[derive(Clone, Debug)]"]),
    `pub enum ${type} {`,
    ...entries.kinds.map(({ kind, struct }) => `    ${pascal(kind)}${struct ? `(${named(struct)})` : ""},`),
    "}",
    "",
    `impl ${named(entries, "'_")} {`,
    "    #[must_use]",
    `    pub fn kind(&self) -> ${kindName(model)} {`,
    "        match self {",
    ...entries.kinds.map(
      ({ kind, struct }) =>
        `            Self::${pascal(kind)}${struct ? "(_)" : ""} => ${kindName(model)}::${pascal(kind)},`,
    ),
    "        }",
    "    }",
    "}",
    ...conversions,
  ]
}

const kindOf = (model: Model): string[] => [
  "/// The kinds of entries, as the values of a part tell them apart.",
  "#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]",
  `pub enum ${kindName(model)} {`,
  ...kindsIn(model).map((kind) => `    ${pascal(kind)},`),
  "}",
]

const valueOf = ({ name }: Model): string[] => [
  `/// What is chosen in a ${name}. \`new\` takes one text or none, \`multiple\` a list.`,
  "#[derive(Debug)]",
  `pub enum ${name}Value<'a> {`,
  "    One(&'a mut Option<String>),",
  "    Several(&'a mut Vec<String>),",
  "}",
]

/** Its name in the contract, behind the group that carries it: `undo.onPress`. */
export const wordOf = ({ name, group }: Event): string => (group ? `${group}.${name}` : name)

/** The event of the value that is a list while `multiple` is on. */
export const severalOf = (event: Event): string => event.variant.replace(/(Change)?$/, "s$1")

/** Whether an event has a second form with a list. */
export const hasSeveral = (model: Model, event: Event): boolean =>
  model.twoForms && event.name === model.value?.option.event && !event.ofEntry && event.group === undefined
function variantsOf(model: Model, event: Event): string[] {
  const value = event.value && rustType(event.value)
  if (event.ofEntry)
    return [
      `/// \`${event.name}\` of the entry whose part this is, such as \`row/copy-path\`.`,
      `${event.variant} { part: String${value ? `, value: ${value}` : ""} },`,
    ]
  return [
    `/// \`${wordOf(event)}\`.`,
    `${event.variant}${value ? `(${value})` : ""},`,
    ...(hasSeveral(model, event)
      ? [`/// \`${event.name}\` while several can be chosen.`, `${severalOf(event)}(Vec<String>),`]
      : []),
  ]
}

/** The method of the answer that tells whether an event was fired. */
function methodOf(model: Model, event: Event): string[] {
  const type = `${model.name}Event`
  const value = event.value && rustType(event.value)
  if (event.ofEntry)
    return [
      `/// The part of the entry that fired \`${event.name}\`${value ? ", and the new value" : ""}.`,
      "#[must_use]",
      `pub fn ${event.method}(&self) -> Option<${value ? `(&str, &${value})` : "&str"}> {`,
      "    self.events.iter().find_map(|event| match event {",
      value
        ? `        ${type}::${event.variant} { part, value } => Some((part.as_str(), value)),`
        : `        ${type}::${event.variant} { part } => Some(part.as_str()),`,
      ...(model.events.length > 1 ? ["        _ => None,"] : []),
      "    })",
      "}",
    ]
  const patterns = [
    `${type}::${event.variant}${value ? "(_)" : ""}`,
    ...(hasSeveral(model, event) ? [`${type}::${severalOf(event)}(_)`] : []),
  ]
  return [
    `/// Whether \`${wordOf(event)}\` was fired in this frame.`,
    "#[must_use]",
    `pub fn ${event.method}(&self) -> bool {`,
    `    self.events.iter().any(|event| matches!(event, ${patterns.join(" | ")}))`,
    "}",
  ]
}

const eventsOf = (model: Model): string[] => [
  "/// What an application can learn from it, by the names of the contract.",
  "#[derive(Clone, Debug, PartialEq)]",
  `pub enum ${model.name}Event {`,
  ...indent(model.events.flatMap((event) => variantsOf(model, event))),
  "}",
  "",
  "/// What `show` answers.",
  "#[derive(Clone, Debug)]",
  `pub struct ${model.name}Answer {`,
  "    pub response: egui::Response,",
  "    /// Everything that was fired in this frame, in its order.",
  `    pub events: Vec<${model.name}Event>,`,
  "}",
  "",
  `impl ${model.name}Answer {`,
  "    pub(crate) fn new(response: egui::Response) -> Self {",
  "        Self { response, events: Vec::new() }",
  "    }",
  ...indent(model.events.flatMap((event) => ["", ...methodOf(model, event)])),
  "}",
]

function kindOfProperty(property: string): "color" | "text" | "shadow" | "number" {
  if ((COLOR_PROPERTIES as readonly string[]).includes(property)) return "color"
  return property === "text" || property === "shadow" ? property : "number"
}

/** One function for each property of each part, and one for the press area. */
function valuesOf(model: Model): string[][] {
  const { parts, access } = model.contract
  const blocks = Object.entries(parts).flatMap(([part, { about, on: _, ...properties }]) =>
    Object.entries(properties).map(([property, value], index) => {
      const name = `${snake(part)}_${snake(property)}`
      const lines =
        property === "underline"
          ? flagFor(model, name, value as Flag)
          : functionFor(model, name, value as Value, kindOfProperty(property))
      return [...(index === 0 && about ? doc(`${pascal(part)}: ${about}`) : []), ...lines]
    }),
  )
  if (access.press !== undefined)
    blocks.push([
      "/// How wide and how high the area that takes a press is at least.",
      ...functionFor(model, "press_area", access.press, "number"),
    ])
  return blocks
}

/** What a look can take from elsewhere, module by module. It imports those that it names. */
const ELSEWHERE: [from: string, names: string[]][] = [
  ["core::time", ["Duration"]],
  ["pickman_behavior::spring", ["Spring", "Transition"]],
  [
    "pickman_tokens",
    [
      ...["BoxShadow", "Breakpoint", "Color", "Colors", "Control", "Cubic"],
      ...["Motion", "Opacity", "Radius", "Shadow", "Space", "Text"],
    ],
  ],
  [
    "crate::shared::look",
    [
      "Choices",
      "Content",
      "IconOption",
      "Movement",
      "MovementUnit",
      "Reduced",
      "States",
      "TextLook",
      "Timing",
    ],
  ],
]

/** Lints that a person would mind. Here each repeats what the contract says. */
const ALLOWED = [
  "dead_code",
  "clippy::collapsible_else_if",
  "clippy::collapsible_match",
  "clippy::if_same_then_else",
  "clippy::large_enum_variant",
  "clippy::match_like_matches_macro",
  "clippy::match_single_binding",
  "clippy::needless_bool",
  "clippy::needless_lifetimes",
  "clippy::too_many_arguments",
  "clippy::unnecessary_find_map",
]

function importsOf(code: string): string[] {
  const bare = code.replace(/^\s*\/\/.*$/gm, "").replace(/"(?:\\.|[^"\\])*"/g, '""')
  return ELSEWHERE.flatMap(([from, names]) => {
    // A name behind `::` belongs to something else, such as a kind of entry that is called Text.
    const used = names.filter((name) => new RegExp(`(?<![\\w:])${name}\\b`).test(bare))
    return used.length === 0 ? [] : [`use ${from}::${used.length === 1 ? used[0] : `{${used.join(", ")}}`};`]
  })
}

/** The names in the look of a component that an application needs. */
export const exportsOf = (model: Model): string[] =>
  [
    ...model.enums.map((one) => one.name),
    ...model.structs.map((one) => one.name),
    ...model.entries.map((one) => one.name),
    ...(model.entries.length > 0 ? [kindName(model)] : []),
    ...(model.events.length > 0 ? [`${model.name}Event`, `${model.name}Answer`] : []),
  ].sort()

export function lookOf(model: Model): string {
  const { contract } = model
  const values = valuesOf(model)
  // A value can run along the kinds of a list that has only one.
  const runsAlongKinds = values.some((lines) => lines.some((line) => line.includes(kindName(model))))
  const blocks = [
    ...model.enums.map(enumOf),
    ...model.structs.map(structOf),
    ...model.entries.map((entries) => entriesOf(model, entries)),
    ...(model.entries.length > 0 || runsAlongKinds ? [kindOf(model)] : []),
    ...(model.twoForms ? [valueOf(model)] : []),
    ...(model.events.length > 0 ? [eventsOf(model)] : []),
    ...values,
    ...numbersOf(contract),
    ...movementsOf(contract),
  ]
  const code = blocks.map((lines) => lines.join("\n")).join("\n\n")
  const imports = importsOf(code)
  return [
    `// ${GENERATED_BY}`,
    "",
    `//! The options and the look of ${contract.name}, from its contract in \`design/components/\`.`,
    "",
    "#![allow(",
    ...ALLOWED.map((lint) => `    ${lint},`),
    '    reason = "it says what the contract says, whether the component needs it yet or not"',
    ")]",
    "",
    ...(imports.length > 0 ? [...imports, ""] : []),
    code,
    "",
  ].join("\n")
}
