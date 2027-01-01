// `mounts.g.dart` of the gallery: one function for each built component, which builds it from the
// options of a case and uses every option once. A component that forgets one does not compile.

import { kindsOf } from "../../../contracts/options"
import type { Contract, Gallery, Option, Options } from "../../../contracts/types"
import { mapOf } from "../../../contracts/value"
import { componentNamed } from "../../../contracts/names"
import { camel, capital, folderOf, small, text } from "./dart"
import { defaultOf, hasTwoForms, isHere, kindsOfList, listOf, optionsHere, typeOf, type Types } from "./types"

/** What JSON cannot hold. A fixture hands it to the function that mounts the component. */
const isHanded = ({ type }: Option) => type === "content" || type === "target"

type Handed = { name: string; type: string; required: boolean }

const ENTRY = "Map<String, Object?> entry"

/** The name of a function that reads an entry or a group: `_tabsItem` for `PmTabsItem`. */
const readerOf = (type: string) => `_${small(type.slice(2))}`

/**
 * Everything that a fixture hands over: a content or a target among the options, and for one inside
 * an entry a function that gives it for that entry.
 */
function handedOf(types: Types): { own: Handed[]; inside: Handed[] } {
  const { contract } = types
  const own = optionsHere(contract.options)
    .filter(([, option]) => isHanded(option))
    .map(([name, option]) => ({
      name,
      type: typeOf(name, option, types),
      required: option.required === true,
    }))
  const holders = [
    ...kindsOf(contract.options).map(({ own }) => [types.kinds.get(own), own] as const),
    ...[...types.named].map(([option, type]) => [type, option.fields ?? {}] as const),
  ]
  const inside = holders.flatMap(([type, fields]) =>
    optionsHere(fields)
      .filter(([, option]) => type !== undefined && isHanded(option))
      .map(([name, option]) => ({
        name: handedName(type!, name, contract),
        type: `${typeOf(name, option, types)} Function(${ENTRY})`,
        required: option.required === true,
      })),
  )
  return { own, inside }
}

const handedName = (type: string, field: string, contract: Contract) =>
  small(type.slice(`Pm${contract.name}`.length)) + capital(field)

/** The part that stands for one entry, such as `row`: its role or its name comes from the entry. */
function partOfEntries(contract: Contract, fields: Options): string | undefined {
  const named = Object.entries(contract.access.parts ?? {})
  const along = named.find(([, { role }]) => mapOf(role)?.axis === "entry")
  return (along ?? named.find(([, { name }]) => name !== undefined && Object.hasOwn(fields, name)))?.[0]
}

/** How the code of one component reads its options from JSON. */
function readingOf(types: Types) {
  const { contract } = types
  const { own, inside } = handedOf(types)
  const passed = inside.map(({ name }) => `, ${name}: ${name}`).join("")

  /** The value of an option, or null when the case does not set it. */
  function raw(name: string, option: Option, handed: string, several: boolean): string {
    const key = text(name)
    switch (option.type) {
      case "boolean":
        return `given.flag(${key})`
      case "string":
        return `given.text(${key})`
      case "number":
        return `given.number(${key})`
      case "enum":
        return `given.choice(${key}, ${types.named.get(option)!}.values)`
      case "icon":
        return `switch (given.icon(${key})) { final icon? => PmIcon(icon), null => null }`
      case "entry":
        return several ? `given.texts(${key})` : `given.text(${key})`
      case "group":
        return `given.group(${key}, (group) => ${readerOf(types.named.get(option)!)}(group, emit${passed}))`
      case "list": {
        const reader = readerOf(types.entries.get(listOf(option, contract))!)
        return `given.entries(${key}, (entry) => ${reader}(entry, emit${passed}))`
      }
      default:
        return handed
    }
  }

  function valueOf(name: string, option: Option, handed: string, several = false): string {
    const value = raw(name, option, handed, several)
    if (isHanded(option)) return value
    if (option.required === true) return `given.needed(${text(name)}, ${value})`
    if (several && option.type === "entry") return `${value} ?? const []`
    const fallback = defaultOf(option, types)
    return fallback === undefined ? value : `${value} ?? ${fallback}`
  }

  /** The arguments of the component: its options in the order of the contract, then its events. */
  function argumentsOf(several: boolean): string[] {
    const options = optionsHere(contract.options)
      // Which form it is says this one, so neither form takes it.
      .filter(([name]) => !(name === "multiple" && hasTwoForms(contract)))
      .flatMap(([name, option]) => {
        const type = typeOf(name, option, types, several)
        return [
          `${name}: ${valueOf(name, option, name, several)},`,
          ...(option.event
            ? [`${option.event}: (${type} value) => emit(${text(option.event)}, value),`]
            : []),
        ]
      })
    const events = Object.keys(contract.events ?? {}).map((event) => `${event}: () => emit(${text(event)}),`)
    return [...options, ...events]
  }

  /** The fields of an entry or of a group. `part` is where its events come from, as Dart. */
  function fieldsOf(type: string, fields: Options, part: string, byLabel: boolean): string[] {
    return optionsHere(fields).flatMap(([name, option]) => {
      const event = (event: string, where = part) => `'${where && `${where}.`}${event}'`
      if (option.type === "event") return [`${name}: () => emit(${event(name)}),`]
      const inside = `${handedName(type, name, contract)}${option.required === true ? "" : "?.call"}(given.json)`
      const lines = [`${name}: ${valueOf(name, option, inside)},`]
      if (option.event) {
        // The value of a group of rows is one of its rows, so that row carries the event.
        const rows = optionsHere(fields).find(
          ([, inner]) =>
            inner.type === "list" && kindsOfList(inner, contract).some(([, one]) => Object.hasOwn(one, name)),
        )
        const where =
          part && rows && byLabel
            ? `${part.split("/")[0]}/\${given.slugAmong(${text(rows[0])}, ${text(name)}, value)}`
            : part
        const type = typeOf(name, option, types)
        lines.push(`${option.event}: (${type} value) => emit(${event(option.event, where)}, value),`)
      }
      return lines
    })
  }

  const call = (indent: string, name: string, lines: string[]) =>
    lines.length === 0
      ? `const ${name}()`
      : [`${name}(`, ...lines.map((line) => `${indent}  ${line}`), `${indent})`].join("\n")

  /** The functions that read an entry or a group from JSON, each used by the ones around it. */
  function readers(): string[] {
    const functions: string[] = []
    const parameters = `CaseOptions given, Emit emit${
      inside.length > 0
        ? `, {${inside.map(({ name, type, required }) => `required ${type}${required ? "" : "?"} ${name}`).join(", ")}}`
        : ""
    }`
    const visit = (options: Options, menu: boolean | undefined) => {
      for (const [name, option] of optionsHere(options)) {
        if (option.type === "group") {
          const type = types.named.get(option)!
          const body = call("    ", type, fieldsOf(type, option.fields!, "", false))
          functions.push(`${type} ${readerOf(type)}(${parameters}) =>\n    ${body};`)
          visit(option.fields!, menu)
        } else if (option.type === "list" && typeof option.entries === "object") {
          const kinds = Object.entries(option.entries)
          // The rows of a menu, a list with several kinds, are named by their label.
          const byLabel = menu ?? kinds.length > 1
          const built = kinds.map(([kind, fields]) => {
            const type = types.kinds.get(fields)!
            const part = partOfEntries(contract, fields)
            const key = ["value", "label"].filter((field) => fields[field]?.type === "string")
            const slug = byLabel ? key.includes("label") : key[0] === "label"
            const entry = slug
              ? "/${given.slug('label')}"
              : key[0] === "value"
                ? "/${given.text('value')}"
                : ""
            const lines = (indent: string) =>
              call(indent, type, fieldsOf(type, fields, part ? part + entry : "", byLabel))
            return { kind, lines }
          })
          const type = types.entries.get(option)!
          functions.push(
            built.length === 1
              ? `${type} ${readerOf(type)}(${parameters}) =>\n    ${built[0]!.lines("    ")};`
              : [
                  `${type} ${readerOf(type)}(${parameters}) =>`,
                  "    switch (given.text('kind')) {",
                  ...built.map(({ kind, lines }) => `      ${text(kind)} => ${lines("      ")},`),
                  `      final kind => throw ArgumentError.value(kind, ${text(name)}, 'has no entry of this kind'),`,
                  "    };",
                ].join("\n"),
          )
          for (const [, fields] of kinds) visit(fields, byLabel)
        }
      }
    }
    visit(contract.options, undefined)
    return functions
  }

  const handed = [...own, ...inside]
  return { argumentsOf, call, readers, handed }
}

/** A component that stands in the tree. */
function placed(types: Types): string[] {
  const { name } = types.contract
  const { argumentsOf, call, readers, handed } = readingOf(types)
  const parameters = handed.map(({ name, type, required }) =>
    required ? `required ${type} ${name}` : `${type}? ${name}`,
  )
  const head =
    parameters.length === 0
      ? `Widget mount${name}(Map<String, Object?> options, Emit emit) {`
      : [
          `Widget mount${name}(`,
          "  Map<String, Object?> options,",
          "  Emit emit, {",
          ...parameters.map((parameter) => `  ${parameter},`),
          "}) {",
        ].join("\n")
  return [
    [
      `/// ${name} with the options of a case.`,
      head,
      "  final given = CaseOptions(options);",
      ...(hasTwoForms(types.contract)
        ? [
            "  if (given.flag('multiple') ?? false) {",
            `    return ${call("    ", `Pm${name}.multiple`, argumentsOf(true))};`,
            "  }",
          ]
        : []),
      `  return ${call("  ", `Pm${name}`, argumentsOf(false))};`,
      "}",
    ].join("\n"),
    ...readers(),
  ]
}

/**
 * A component that an application calls, as in `PmToaster.of(context).toast(…)`. It has no place in
 * the tree, so an empty widget calls it once and updates it when its options change.
 */
function called(types: Types): string[] {
  const { name } = types.contract
  const { argumentsOf, call, readers } = readingOf(types)
  const mounted = `_Mounted${name}`
  return [
    [
      `/// ${name} with the options of a case. It is called once, and updated when it gets another map.`,
      `Widget mount${name}(Map<String, Object?> options, Emit emit) =>`,
      `    ${mounted}(options: options, emit: emit);`,
    ].join("\n"),
    [
      `class ${mounted} extends StatefulWidget {`,
      `  const ${mounted}({required this.options, required this.emit});`,
      "",
      "  final Map<String, Object?> options;",
      "  final Emit emit;",
      "",
      "  @override",
      `  State<${mounted}> createState() => ${mounted}State();`,
      "}",
    ].join("\n"),
    [
      `class ${mounted}State extends State<${mounted}> {`,
      `  Pm${name}Handle? handle;`,
      "",
      "  @override",
      "  void initState() {",
      "    super.initState();",
      "    WidgetsBinding.instance.addPostFrameCallback(call);",
      "  }",
      "",
      "  @override",
      `  void didUpdateWidget(${mounted} old) {`,
      "    super.didUpdateWidget(old);",
      "    if (identical(old.options, widget.options)) return;",
      "    WidgetsBinding.instance.addPostFrameCallback(call);",
      "  }",
      "",
      "  /// After the frame, because what shows it may not change while the tree is being built.",
      "  void call(Duration _) {",
      "    if (!mounted) return;",
      "    final given = CaseOptions(widget.options);",
      "    final emit = widget.emit;",
      "    final shown = handle;",
      "    if (shown != null) {",
      `      return ${call("      ", "shown.update", argumentsOf(false))};`,
      "    }",
      `    handle = ${call("    ", `Pm${name}er.of(context).${small(name)}`, argumentsOf(false))};`,
      "  }",
      "",
      "  @override",
      "  Widget build(BuildContext context) => const SizedBox.shrink();",
      "}",
    ].join("\n"),
    ...readers(),
  ]
}

const isCalled = ({ name }: Contract) => componentNamed(name)!.called

export const mountOf = (types: Types): string =>
  (isCalled(types.contract) ? called(types) : placed(types)).join("\n\n")

/** The names that the package exports from the code of a component itself. */
export const classesOf = ({ name, ...contract }: Contract): string[] =>
  isCalled({ name, ...contract }) ? [`Pm${name}er`, `Pm${name}Handle`] : [`Pm${name}`]

/** The fixtures that a case or an example stands in on this platform. */
function fixturesOf(contract: Contract, gallery: Gallery | undefined): string[] {
  const scenes = [...contract.cases, ...(gallery?.examples ?? [])].filter(isHere)
  return Object.keys(contract.fixtures ?? {}).filter((name) => scenes.some(({ fixture }) => fixture === name))
}

const pageOf = ({ name }: Contract) => `${folderOf(name)}_page`

/** The files of the gallery in which a person writes the first example and the fixtures. */
export function pagesOf(contract: Contract, gallery: Gallery | undefined): string {
  const files = ["example", ...fixturesOf(contract, gallery).map((name) => name.replaceAll("-", "_"))]
  return files
    .map((file) => `import 'components/${folderOf(contract.name)}/${file}.dart' as ${pageOf(contract)};`)
    .join("\n")
}

/** What the list says of one component. */
export function listed(types: Types, gallery: Gallery | undefined): string {
  const { contract } = types
  const { own, inside } = handedOf(types)
  const alone = [...own, ...inside].every(({ required }) => !required)
  const fixtures = fixturesOf(contract, gallery)
  const page = pageOf(contract)
  return [
    `  ${text(componentNamed(contract.name)!.file)}: MountedComponent(`,
    ...(alone ? [`    mount: mount${contract.name},`] : []),
    `    example: ${page}.example,`,
    ...(fixtures.length > 0
      ? [
          "    fixtures: {",
          ...fixtures.map((name) => `      ${text(name)}: ${page}.${camel(name)}Fixture,`),
          "    },",
        ]
      : []),
    "  ),",
  ].join("\n")
}

/** What every mount needs. It stands in the file from the start, so that no component adds to it. */
export const SHARED = `/// Takes an event of the component under test, by its name in the contract and with its value, if it
/// has one. An event of an entry carries its part: \`row/copy-path.onPress\`.
typedef Emit = void Function(String event, [Object? value]);

/// Builds a component, or a fixture around it, from the options of a case.
typedef Mount = Widget Function(Map<String, Object?> options, Emit emit);

/// What the gallery and the runner of the cases know of one component.
class MountedComponent {
  const MountedComponent({
    this.mount,
    required this.example,
    this.fixtures = const {},
  });

  /// The component alone. Null when it needs a content, which only a fixture gives it.
  final Mount? mount;

  /// The first example of its page, written by hand.
  final WidgetBuilder example;

  /// Its fixtures, by their names in the contract.
  final Map<String, Mount> fixtures;
}

/// The options of a case, or the fields of an entry or a group in them, as JSON holds them. What is
/// not set, or set to null, is null here.
extension type const CaseOptions(Map<String, Object?> json) {
  bool? flag(String name) => json[name] as bool?;

  String? text(String name) => json[name] as String?;

  num? number(String name) => json[name] as num?;

  List<String>? texts(String name) =>
      (json[name] as List<Object?>?)?.cast<String>().toList();

  T? choice<T extends Enum>(String name, List<T> values) =>
      switch (text(name)) {
        final value? => values.byName(value),
        null => null,
      };

  PmIconData? icon(String name) => switch (text(name)) {
    final icon? =>
      PmIcons.all[icon] ??
          (throw ArgumentError.value(icon, name, 'is no icon of the kit')),
    null => null,
  };

  T? group<T>(String name, T Function(CaseOptions group) read) =>
      switch (json[name]) {
        final Map<String, Object?> group => read(CaseOptions(group)),
        _ => null,
      };

  List<T>? entries<T>(String name, T Function(CaseOptions entry) read) =>
      switch (json[name]) {
        final List<Object?> entries => [
          for (final entry in entries)
            read(CaseOptions(entry! as Map<String, Object?>)),
        ],
        _ => null,
      };

  /// The value of an option that has to be set.
  T needed<T extends Object>(String name, T? value) =>
      value ?? (throw ArgumentError('the option $name is required'));

  /// A text as the names of parts write it: \`copy-path\` for "Copy path".
  String slug(String name) => (text(name) ?? '')
      .toLowerCase()
      .replaceAll(RegExp(r'[^\\p{L}\\p{N}]+', unicode: true), '-')
      .replaceAll(RegExp(r'^-|-$'), '');

  /// The label, written like that, of the entry in a list whose field has this value.
  String slugAmong(String list, String field, String value) =>
      entries(list, (entry) => entry)!
          .firstWhere((entry) => entry.text(field) == value)
          .slug('label');
}`
