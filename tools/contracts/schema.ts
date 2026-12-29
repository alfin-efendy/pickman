// Holds a value of JSON against a JSON Schema, with the keywords that design/component.schema.json
// uses and no others. A keyword it does not know stops it, so that no rule is ever passed over.

export type Schema = boolean | { [keyword: string]: unknown }
export type Path = (string | number)[]
/** One broken rule: where it is broken, by which keyword, and what was expected instead. */
export type Fault = { path: Path; keyword: string; reason: string }

type Node = { [keyword: string]: unknown }
type Json = { [key: string]: unknown }

/** What a keyword finds wrong with a value. `node` is the schema that the keyword stands in. */
type Keyword = (argument: never, value: unknown, path: Path, node: Node, run: Run) => Fault[]
type Run = {
  root: Schema
  check: (schema: Schema, value: unknown, path: Path) => Fault[]
  describe: (schema: Schema) => string
}

export const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const typeOf = (value: unknown): string =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const TYPES: Record<string, string> = {
  string: "a text",
  number: "a number",
  boolean: "true or false",
  object: "an object",
  array: "a list",
  null: "null",
}

const quoted = (values: readonly unknown[]) => values.map((value) => JSON.stringify(value)).join(", ")
const many = (count: number, one: string, more = `${one}s`) => `${count} ${count === 1 ? one : more}`

/** A value as a refusal shows it, never longer than a line can take. */
export function shown(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value)
  return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

/** `parts.control.fill` and `cases[2].do[0]`. */
export const formatPath = (path: Path): string =>
  path
    .map((step, index) => (typeof step === "number" ? `[${step}]` : index === 0 ? step : `.${step}`))
    .join("")

const fault = (path: Path, keyword: string, expected: string, found: string): Fault[] => [
  { path, keyword, reason: `expected ${expected}, found ${found}` },
]

/** A keyword that says how large, how long or how many something has to be. */
const limit =
  (
    keyword: string,
    measure: (value: unknown) => number | undefined,
    holds: (measured: number, argument: number) => boolean,
    words: (argument: number) => string,
    found: (value: unknown, measured: number) => string = (value) => shown(value),
  ): Keyword =>
  (argument: never, value, path) => {
    const measured = measure(value)
    if (measured === undefined || holds(measured, argument)) return []
    return fault(path, keyword, words(argument), found(value, measured))
  }

const numberOf = (value: unknown) => (typeof value === "number" ? value : undefined)
const lengthOf = (value: unknown) => (typeof value === "string" ? [...value].length : undefined)
const itemsOf = (value: unknown) => (Array.isArray(value) ? value.length : undefined)
const keysOf = (value: unknown) => (isObject(value) ? Object.keys(value).length : undefined)
const least = (a: number, b: number) => a >= b
const most = (a: number, b: number) => a <= b
const countFound = (_: unknown, measured: number) => (measured === 0 ? "none" : String(measured))

/** What a `$ref` such as `#/$defs/step` points at. */
function resolve(root: Schema, reference: string): Schema {
  let node: unknown = root
  for (const step of reference.split("/").slice(1)) node = isObject(node) ? node[step] : undefined
  if (node === undefined) throw new Error(`the schema points at ${reference}, which is not there`)
  return node as Schema
}

/** The kinds of fault that say: this is not the form that was meant at all. */
const FORM = ["type", "const", "enum"]

/** The keywords that say something to a reader and forbid nothing. */
const WORDS = ["$schema", "$id", "$defs", "title", "description"]

const KEYWORDS: Record<string, Keyword> = {
  $ref: (reference: string, value, path, _node, run) => run.check(resolve(run.root, reference), value, path),
  type: (type: string | string[], value, path, node, run) =>
    [type].flat().includes(typeOf(value)) ? [] : fault(path, "type", run.describe(node), shown(value)),
  const: (constant: unknown, value, path) =>
    same(constant, value) ? [] : fault(path, "const", JSON.stringify(constant), shown(value)),
  enum: (values: unknown[], value, path) =>
    values.some((one) => same(one, value))
      ? []
      : fault(path, "enum", `one of ${quoted(values)}`, shown(value)),
  pattern: (pattern: string, value, path) =>
    typeof value !== "string" || new RegExp(pattern, "u").test(value)
      ? []
      : fault(path, "pattern", `a text of the form ${pattern}`, shown(value)),

  minLength: limit("minLength", lengthOf, least, (n) => `at least ${many(n, "character")}`),
  minimum: limit("minimum", numberOf, least, (n) => `a number of at least ${n}`),
  maximum: limit("maximum", numberOf, most, (n) => `a number of at most ${n}`),
  exclusiveMinimum: limit(
    "exclusiveMinimum",
    numberOf,
    (a, b) => a > b,
    (n) => `a number above ${n}`,
  ),
  minItems: limit("minItems", itemsOf, least, (n) => `at least ${many(n, "entry", "entries")}`, countFound),
  maxItems: limit("maxItems", itemsOf, most, (n) => `at most ${many(n, "entry", "entries")}`, countFound),
  minProperties: limit("minProperties", keysOf, least, (n) => `at least ${many(n, "key")}`, countFound),
  maxProperties: limit(
    "maxProperties",
    keysOf,
    most,
    (n) => `at most ${many(n, "key")}`,
    (value) => quoted(Object.keys(value as Json)),
  ),

  required: (keys: string[], value, path) =>
    !isObject(value)
      ? []
      : keys
          .filter((key) => !Object.hasOwn(value, key))
          .flatMap((key) => fault(path, "required", `the key "${key}"`, "none")),
  properties: (properties: Record<string, Schema>, value, path, _node, run) =>
    !isObject(value)
      ? []
      : Object.entries(properties).flatMap(([key, schema]) =>
          Object.hasOwn(value, key) ? run.check(schema, value[key], [...path, key]) : [],
        ),
  additionalProperties: (schema: Schema, value, path, node, run) => {
    if (!isObject(value)) return []
    const known = Object.keys((node["properties"] as Json | undefined) ?? {})
    return Object.keys(value)
      .filter((key) => !known.includes(key))
      .flatMap((key) =>
        schema === false
          ? fault([...path, key], "additionalProperties", `one of the keys ${quoted(known)}`, `"${key}"`)
          : run.check(schema, value[key], [...path, key]),
      )
  },
  propertyNames: (schema: Schema, value, path, _node, run) =>
    !isObject(value) ? [] : Object.keys(value).flatMap((key) => run.check(schema, key, [...path, key])),

  prefixItems: (schemas: Schema[], value, path, _node, run) =>
    !Array.isArray(value)
      ? []
      : schemas.flatMap((schema, index) =>
          index < value.length ? run.check(schema, value[index], [...path, index]) : [],
        ),
  items: (schema: Schema, value, path, node, run) => {
    if (!Array.isArray(value)) return []
    const before = ((node["prefixItems"] as Schema[] | undefined) ?? []).length
    return value.flatMap((entry, index) => (index < before ? [] : run.check(schema, entry, [...path, index])))
  },

  allOf: (schemas: Schema[], value, path, _node, run) =>
    schemas.flatMap((schema) => run.check(schema, value, path)),
  oneOf: (schemas: Schema[], value, path, _node, run) => {
    const results = schemas.map((schema) => ({ schema, faults: run.check(schema, value, path) }))
    const held = results.filter(({ faults }) => faults.length === 0)
    if (held.length === 1) return []
    if (held.length > 1) {
      const forms = held.map(({ schema }) => run.describe(schema)).join("; or ")
      return fault(path, "oneOf", `only one of: ${forms}`, `${held.length} of them`)
    }
    // An object or a list that only one of the forms could be meant for: its own faults say more
    // than a list of all forms, because they name the place inside it.
    const meant = results.filter(
      ({ faults }) => !faults.some((one) => one.path.length === path.length && FORM.includes(one.keyword)),
    )
    if (typeof value === "object" && meant.length === 1) return meant[0]!.faults
    return fault(path, "oneOf", schemas.map((schema) => run.describe(schema)).join("; or "), shown(value))
  },
  not: (schema: Schema, value, path, _node, run) =>
    run.check(schema, value, path).length > 0
      ? []
      : fault(path, "not", `anything but ${run.describe(schema)}`, shown(value)),
  if: (schema: Schema, value, path, node, run) => {
    const next = node[run.check(schema, value, path).length === 0 ? "then" : "else"] as Schema | undefined
    return next === undefined ? [] : run.check(next, value, path)
  },
  // `if` reads both of them.
  then: () => [],
  else: () => [],
}

/** A schema in words, for "expected ...". */
function describe(root: Schema, schema: Schema): string {
  if (typeof schema === "boolean") return schema ? "anything" : "nothing"
  if (typeof schema["$ref"] === "string") return describe(root, resolve(root, schema["$ref"]))
  if ("const" in schema) return JSON.stringify(schema["const"])
  if (Array.isArray(schema["enum"])) return `one of ${quoted(schema["enum"])}`
  if (Array.isArray(schema["oneOf"]))
    return (schema["oneOf"] as Schema[]).map((one) => describe(root, one)).join("; or ")
  if (typeof schema["pattern"] === "string") return `a text of the form ${schema["pattern"]}`
  if (typeof schema["minLength"] === "number")
    return `a text of at least ${many(schema["minLength"], "character")}`
  if (schema["type"] !== undefined)
    return [schema["type"] as string | string[]]
      .flat()
      .map((type) => TYPES[type] ?? type)
      .join(" or ")
  if (Array.isArray(schema["required"]))
    return `the key${schema["required"].length === 1 ? "" : "s"} ${(schema["required"] as string[]).map((key) => `"${key}"`).join(" and ")}`
  return "what the schema says"
}

/**
 * Every rule of a schema that a value breaks, or nothing. `matched` is told each schema that a part
 * of the value has met, also one inside a form that did not hold in the end.
 */
export function validate(
  root: Schema,
  value: unknown,
  matched: (schema: Schema) => void = () => {},
): Fault[] {
  const run: Run = {
    root,
    describe: (schema) => describe(root, schema),
    check: (schema, inner, path) => {
      if (schema === true) return []
      if (schema === false) return fault(path, "false", "nothing", shown(inner))
      const faults = Object.entries(schema).flatMap(([keyword, argument]) => {
        if (WORDS.includes(keyword)) return []
        const rule = KEYWORDS[keyword]
        if (!rule) throw new Error(`the schema uses the keyword ${keyword}, which the reader does not know`)
        return rule(argument as never, inner, path, schema, run)
      })
      if (faults.length === 0) matched(schema)
      return faults
    },
  }
  return run.check(root, value, [])
}
