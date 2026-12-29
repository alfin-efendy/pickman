// `mounts.rs` of the gallery: one function for each built component, which builds it from the
// options of a case and uses every option once. A component that forgets one does not compile.

import { componentNamed } from "../../../contracts/names"
import type { Contract, Gallery } from "../../../contracts/types"
import { hasSeveral, severalOf, wordOf } from "./look"
import {
  behind,
  defaultOf,
  holds,
  indent,
  named,
  onEgui,
  pascal,
  quoted,
  snake,
  type Entries,
  type Event,
  type Field,
  type Model,
  type Struct,
} from "./model"

/** A content inside an entry. A fixture gives a function that draws it for each entry. */
type Inside = { struct: Struct; field: Field; name: string; required: boolean }

const isContent = ({ type }: Field) => type.is === "content"
const isRequired = ({ option }: Field) => option.required === true

/** The contents that entries and groups hold. Their names begin with the kind: `item_content`. */
const insideOf = (model: Model): Inside[] =>
  model.structs.flatMap((struct) =>
    struct.fields.filter(isContent).map((field) => ({
      struct,
      field,
      name: `${snake(struct.name.slice(model.name.length))}_${field.rust}`,
      required: isRequired(field),
    })),
  )

/** What a fixture draws inside the component itself. */
const CONTENT = "pickman_egui::shared::look::Content"
const DRAWS = "&'a dyn Fn(&mut egui::Ui, &str)"

/** The function that reads an entry or a group: `read_tabs_item` for `TabsItem`. */
const readerOf = (type: Struct | Entries) => `read_${snake(type.name)}`

/** What a reader is called with. The contents only reach those that hold one. */
const callOf = (model: Model, type: Struct | Entries, from: string) =>
  `${readerOf(type)}(${[from, ...(holds(type, ["content"]) ? insideOf(model).map(({ name }) => name) : [])].join(", ")})`

/** The same as a function of one argument. */
const readsOf = (model: Model, type: Struct | Entries): string =>
  holds(type, ["content"]) ? `|fields| ${callOf(model, type, "fields")}` : readerOf(type)

/** An option as `Option<T>`, read from the options of a case. */
function readOf(model: Model, field: Field, from: string): string {
  const { type } = field
  const name = quoted(field.name)
  switch (type.is) {
    case "boolean":
      return `${from}.flag(${name})`
    case "number":
      return `${from}.number(${name})`
    case "string":
    case "entry":
      return `${from}.text(${name})`
    case "icon":
      return `${from}.icon(${name})`
    case "target":
      return `${from}.target(${name})`
    case "enum":
      return `${from}.text(${name}).and_then(${type.of.name}::named)`
    case "group":
      return `${from}.group(${name}).map(${readsOf(model, type.of)})`
    case "list": {
      const each = `.${type.of.single ? "map" : "filter_map"}(${readsOf(model, type.of)})`
      return `${from}.entries(${name}).map(|entries| entries${each}.collect())`
    }
    case "content":
      throw new Error(`${model.name}: no case holds the content ${field.name}`)
  }
}

/** An option that has to be there. */
const neededOf = (model: Model, field: Field, from: string) =>
  `${from}.needed(${quoted(field.name)}, ${readOf(model, field, from)})`

/** Hands an option to the method of its name, when it is set. */
const hand = (model: Model, field: Field, to: string, from: string): string[] => [
  `if let Some(${field.rust}) = ${readOf(model, field, from)} {`,
  `    ${to} = ${to}.${field.rust}(${field.rust});`,
  "}",
]

/** The contents of entries as parameters of a function. */
const takesInside = (model: Model) =>
  insideOf(model).map(({ name, required }) => `${name}: ${required ? DRAWS : `Option<${DRAWS}>`}`)

function readerOfStruct(model: Model, struct: Struct): string[] {
  const isDrawn = holds(struct, ["content"])
  const contents = new Map(
    insideOf(model)
      .filter((one) => one.struct === struct)
      .map((one) => [one.field, one] as const),
  )
  // The application knows an entry by its value, or else by its label.
  const word = ["value", "label"].find((name) => struct.fields.some((field) => field.name === name))
  const whose = word ? `fields.text(${quoted(word)}).unwrap_or_default().to_owned()` : "String::new()"
  const draw = (name: string) => `move |ui: &mut egui::Ui| ${name}(ui, &whose)`

  const needed = struct.fields
    .filter(isRequired)
    .map((field) =>
      contents.has(field)
        ? `{ let whose = ${whose}; ${draw(contents.get(field)!.name)} }`
        : neededOf(model, field, "fields"),
    )
  const rest = struct.fields.filter((field) => !isRequired(field))
  const handed = rest.flatMap((field) => {
    const content = contents.get(field)
    if (!content) return hand(model, field, "read", "fields")
    return [
      `if let Some(${content.name}) = ${content.name} {`,
      `    let whose = ${whose};`,
      `    read = read.${field.rust}(${draw(content.name)});`,
      "}",
    ]
  })
  return [
    `fn ${readerOf(struct)}${isDrawn ? "<'a>" : ""}(${["fields: &Options", ...(isDrawn ? takesInside(model) : [])].join(", ")}) -> ${named(struct, isDrawn ? "'a" : "'static")} {`,
    ...(rest.length === 0
      ? [`    ${struct.name}::new(${needed.join(", ")})`]
      : [`    let mut read = ${struct.name}::new(${needed.join(", ")});`, ...indent(handed), "    read"]),
    "}",
  ]
}

function readerOfEntries(model: Model, entries: Entries): string[] {
  const isDrawn = holds(entries, ["content"])
  return [
    `fn ${readerOf(entries)}${isDrawn ? "<'a>" : ""}(${["fields: &Options", ...(isDrawn ? takesInside(model) : [])].join(", ")}) -> Option<${named(entries, isDrawn ? "'a" : "'static")}> {`,
    '    match fields.text("kind")? {',
    ...entries.kinds.map(({ kind, struct }) =>
      struct
        ? `        ${quoted(kind)} => Some(${callOf(model, struct, "fields")}.into()),`
        : `        ${quoted(kind)} => Some(${entries.name}::${pascal(kind)}),`,
    ),
    "        _ => None,",
    "    }",
    "}",
  ]
}

/** Tells `emit` what was fired, in the words of the contract. */
function emitOf(model: Model): string[] {
  const type = `${model.name}Event`
  const arm = (event: Event): string[] => {
    const value = ((): string | undefined => {
      switch (event.value?.is) {
        case undefined:
          return undefined
        case "boolean":
        case "number":
          return "(*value).into()"
        case "enum":
          return "value.name().into()"
        default:
          return "value.clone().into()"
      }
    })()
    const gives = value ? `Some(${value})` : "None"
    if (event.ofEntry)
      return [
        `${type}::${event.variant} { part${value ? ", value" : ""} } => emit(&format!("{part}.${event.name}"), ${gives}),`,
      ]
    const word = quoted(wordOf(event))
    return [
      `${type}::${event.variant}${value ? "(value)" : ""} => emit(${word}, ${gives}),`,
      ...(hasSeveral(model, event)
        ? [`${type}::${severalOf(event)}(value) => emit(${word}, Some(value.clone().into())),`]
        : []),
    ]
  }
  return [
    `/// Tells \`emit\` each event of a ${model.name}, in the words of its contract.`,
    `pub fn emit_${model.module}(events: &[${type}], emit: &mut Emit<'_>) {`,
    "    for event in events {",
    "        match event {",
    ...model.events.flatMap(arm).map((line) => `            ${line}`),
    "        }",
    "    }",
    "}",
  ]
}

const isCalled = (model: Model) => componentNamed(model.name)?.called === true

/** The value that changes, while the component has it. */
function valueOf(model: Model, field: Field): string {
  const preset = defaultOf(field)
  switch (field.type.is) {
    case "string":
      return `${readOf(model, field, "options")}.${preset === "None" || preset === "String::new()" ? "unwrap_or_default()" : `unwrap_or(${quoted(String(field.option.default))})`}.to_owned()`
    case "entry":
      return `${readOf(model, field, "options")}.map(str::to_owned)${preset === "None" ? "" : `.or_else(|| ${preset})`}`
    default:
      return `${readOf(model, field, "options")}.${preset === "None" ? "unwrap_or_default()" : `unwrap_or(${preset})`}`
  }
}

/** A further value that changes, or nothing while the options do not hold it. */
const furtherOf = (model: Model, field: Field) =>
  `${readOf(model, field, "options")}${["string", "entry"].includes(field.type.is) ? ".map(str::to_owned)" : ""}`

/** The value that goes back into the options, from the variable that holds it. */
const backOf = (field: Field, from: string) => (field.type.is === "enum" ? `${from}.name()` : from)

/** The contents that a fixture gives to the component itself. */
const ownContents = (model: Model) => model.fields.filter(isContent)

function mountOf(model: Model): string[] {
  const { name, module, value, twoForms, inside, further, methods, events } = model
  const called = isCalled(model)
  const contents = ownContents(model)
  const insides = insideOf(model)
  const takes = [
    "ui: &mut egui::Ui",
    "options: &mut Options",
    ...(called || events.length === 0 ? [] : ["emit: &mut Emit<'_>"]),
    ...contents.map(
      (field) => `${field.rust}: ${isRequired(field) ? `${CONTENT}<'_>` : `Option<${CONTENT}<'_>>`}`,
    ),
    ...takesInside(model),
  ]
  // An event of a component is never lost, and a component without one has nobody to tell.
  if (!called && events.length === 0) takes.splice(2, 0, "_: &mut Emit<'_>")

  const args = model.required.filter((field) => field !== value)
  const needed = args.map((field) => [`${field.rust}_given`, neededOf(model, field, "options")] as const)
  const made = twoForms
    ? [
        ...needed.map(([local, read]) => `let ${local} = ${read};`),
        'let multiple = options.flag("multiple").unwrap_or_default();',
        `let mut value = ${valueOf(model, value!)};`,
        `let mut several = options.texts(${quoted(value!.name)}).unwrap_or_default();`,
        "let mut component = if multiple {",
        `    ${name}::multiple(${[...needed.map(([local]) => local), "&mut several"].join(", ")})`,
        "} else {",
        `    ${name}::new(${[...needed.map(([local]) => local), "&mut value"].join(", ")})`,
        "};",
      ]
    : [
        ...(value ? [`let mut value = ${valueOf(model, value)};`] : []),
        `let mut component = ${name}::new(${[...needed.map(([, read]) => read), ...(value ? ["&mut value"] : [])].join(", ")});`,
      ]

  const handed = methods.flatMap((field) => {
    if (!isContent(field)) return hand(model, field, "component", "options")
    return isRequired(field)
      ? [`component = component.${field.rust}(${field.rust});`]
      : [
          `if let Some(${field.rust}) = ${field.rust} {`,
          `    component = component.${field.rust}(${field.rust});`,
          "}",
        ]
  })
  const lent = further.flatMap((field) => [
    `if let Some(${field.rust}) = &mut ${field.rust}_value {`,
    `    component = component.${field.rust}(${field.rust});`,
    "}",
  ])

  const draws = !inside
    ? "ui"
    : isRequired(inside)
      ? `ui, ${inside.rust}`
      : `ui, |ui| if let Some(${inside.rust}) = ${inside.rust} { ${inside.rust}(ui); }`
  const shown = called
    ? [`${name}er::toast(ui.ctx(), component)`]
    : [events.length > 0 ? `let answer = component.show(${draws});` : `component.show(${draws});`]
  const back = [
    ...(value && twoForms
      ? [
          "if multiple {",
          `    options.set(${quoted(value.name)}, several);`,
          "} else {",
          `    options.set(${quoted(value.name)}, value);`,
          "}",
        ]
      : value
        ? [`options.set(${quoted(value.name)}, ${backOf(value, "value")});`]
        : []),
    ...further.flatMap((field) => [
      `if let Some(${field.rust}) = ${field.rust}_value {`,
      `    options.set(${quoted(field.name)}, ${backOf(field, field.rust)});`,
      "}",
    ]),
  ]
  const settled = [...handed, ...lent]
  // Without a method there is nothing to change after `new`.
  const begun =
    settled.length > 0 ? made : made.map((line) => line.replace("let mut component", "let component"))
  return [
    called
      ? `/// Shows a ${name} with the options of a case, and gives its handle. It is called once, not in every frame.`
      : `/// ${name} with the options of a case. What the user changes stands in them afterwards.`,
    `pub fn mount_${module}${insides.length > 0 ? "<'a>" : ""}(${takes.join(", ")})${called ? ` -> ${name}Handle` : ""} {`,
    ...indent([
      ...further.map((field) => `let mut ${field.rust}_value = ${furtherOf(model, field)};`),
      ...begun,
      ...settled,
      ...shown,
      ...(called ? [] : back),
      ...(events.length > 0 && !called ? [`emit_${module}(&answer.events, emit);`] : []),
    ]),
    "}",
  ]
}

/** Everything that the mounts of one component need. */
export const mountsOf = (model: Model): string =>
  [
    mountOf(model),
    ...(model.events.length > 0 ? [emitOf(model)] : []),
    ...model.entries.map((entries) => readerOfEntries(model, entries)),
    ...model.structs.map((struct) => readerOfStruct(model, struct)),
  ]
    .map((lines) => lines.join("\n"))
    .join("\n\n")

/** The names of `pickman_egui` that the mounts of a component use. */
export const usesOf = (model: Model): string[] => [
  model.name,
  ...(isCalled(model) ? [`${model.name}er`, `${model.name}Handle`] : []),
  ...model.enums.map((one) => one.name),
  ...model.structs.map((one) => one.name),
  ...model.entries.map((one) => one.name),
  ...(model.events.length > 0 ? [`${model.name}Event`] : []),
]

/** The fixtures that a case or an example stands in on this platform. */
export function fixturesOf(contract: Contract, gallery: Gallery | undefined): string[] {
  const scenes = [...contract.cases, ...(gallery?.examples ?? [])].filter(onEgui)
  return Object.keys(contract.fixtures ?? {}).filter((name) => scenes.some(({ fixture }) => fixture === name))
}

/** The name of a fixture as a module and a function of Rust. */
export const fixtureName = (name: string): string => snake(name).replaceAll("-", "_")

/** The entry of one component in the list of all that are built. */
export function listedOf(model: Model, gallery: Gallery | undefined): string {
  const file = componentNamed(model.name)?.file ?? model.module
  const first = gallery?.examples.find(onEgui)
  if (!first) throw new Error(`design/gallery/${file}.json has no example for egui`)
  const own = ownContents(model)
  const insides = insideOf(model)
  const alone = !isCalled(model) && !own.some(isRequired) && !insides.some(({ required }) => required)
  // For components with required own contents but no inside contents, generate empty closures
  // so that the cases of Card and similar containers can run without a fixture.
  const nothing = [
    ...own.map((field) => (isRequired(field) ? "Box::new(|_: &mut egui::Ui| {})" : "None")),
    ...insides.map(({ required }) => (required ? "Box::new(|_: &mut egui::Ui| {})" : "None")),
  ]
  const canMount = !isCalled(model) && !insides.some(({ required }) => required)
  const mount =
    nothing.length === 0
      ? [`Some(mount_${model.module})`]
      : [
          `Some(|ui, options, emit| mount_${model.module}(${["ui", "options", "emit", ...nothing].join(", ")}))`,
        ]
  const page = `crate::components::${model.module}`
  return indent([
    "Mounted {",
    `    name: ${quoted(file)},`,
    ...indent(behind("mount: ", canMount ? mount : ["None"], ",")),
    `    example: (${quoted(first.name)}, ${page}::example::example),`,
    "    fixtures: &[",
    ...fixturesOf(model.contract, gallery).map(
      (name) => `        (${quoted(name)}, ${page}::${fixtureName(name)}::${fixtureName(name)}),`,
    ),
    "    ],",
    "},",
  ]).join("\n")
}

/** What every mount needs. It stands in the file from the start, so that no component adds to it. */
export const SHARED = `#![allow(
    clippy::too_many_arguments,
    clippy::type_complexity,
    reason = "a component with several contents takes each of them"
)]

use eframe::egui;

use crate::options::{Emit, Options};

/// Draws a component, or a fixture around it, from the options of a case, and tells \`emit\` its events.
/// It is called in every frame.
pub type Mount = fn(&mut egui::Ui, &mut Options, &mut Emit<'_>);

/// What the gallery and the runner of the cases know of one component.
pub struct Mounted {
    /// The name of its files in \`design/\`.
    pub name: &'static str,
    /// The component alone. None when only a fixture can show it: it needs a content, or it is called.
    pub mount: Option<Mount>,
    /// The first example of its page, by its name in \`design/gallery/\`. A person writes it.
    pub example: (&'static str, fn(&mut egui::Ui)),
    /// Its fixtures, by their names in the contract.
    pub fixtures: &'static [(&'static str, Mount)],
}`
