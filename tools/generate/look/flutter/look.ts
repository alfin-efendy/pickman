// `look.g.dart` of one component: its types, its defaults, and a class such as `ButtonLook` with a
// method for each property of a part, its movements and its numbers.

import type { Contract } from "../../../contracts/types"
import { mapOf, type End } from "../../../contracts/value"
import type { AxisMap, Value } from "../../../contracts/types"
import { GENERATED_BY } from "../../types"
import { growsWithText } from "../grows"
import { capital } from "./dart"
import { movementsOf, numbersOf, type Member } from "./motion"
import { defaultsOf, type Types } from "./types"
import { kindDeclaration, valuesOf } from "./values"

const runsAlong = (value: End | AxisMap<End>, axis: string): boolean => {
  const map = mapOf(value)
  return !!map && (map.axis === axis || map.entries.some(([, inner]) => runsAlong(inner, axis)))
}

/** The values of every part, by the name of the method that gives them. */
function methodsOf(contract: Contract, types: Types): { members: Member[]; styles: string[] } {
  const { method, styles } = valuesOf(types)
  const members: Member[] = []
  for (const [part, { about: _about, on: _on, ...values }] of Object.entries(contract.parts))
    for (const [property, value] of Object.entries(values) as [string, Value][]) {
      const name = part + capital(property)
      members.push({ name, lines: [method(name, property, value, growsWithText(contract, part, property))] })
    }
  if (contract.access.press !== undefined)
    members.push({
      name: "pressArea",
      lines: [
        "  /// The smallest press area, in both directions.",
        method("pressArea", "size", contract.access.press),
      ],
    })
  return { members, styles: styles() }
}

/** The imports that the code needs, and no other, because an unused one is a warning. */
function importsFor(code: string): string[] {
  const bare = code.replace(/^\s*\/\/\/.*$/gm, "")
  const widgets = /\b(Widget|FocusNode)\b/.test(bare)
  return [
    ...(/\bColor\b/.test(bare) && !widgets ? ["import 'dart:ui';", ""] : []),
    ...(widgets ? ["import 'package:flutter/widgets.dart';", ""] : []),
    ...(/\bPm(Spring|Timed)\(/.test(bare) ? ["import '../behavior/spring.dart';"] : []),
    ...(/\bLook[A-Z]/.test(bare) ? ["import '../shared/look.dart';"] : []),
    "import '../tokens/tokens.dart';",
    ...(/\bPmBoxShadow\b/.test(bare) ? ["import '../tokens/value.dart';"] : []),
  ]
}

export function lookOf(types: Types): string {
  const { contract } = types
  const { name } = contract
  const { members, styles } = methodsOf(contract, types)
  const all = [...members, ...movementsOf(contract), ...numbersOf(contract)]
  const twice = all.find((one, index) => all.findIndex((other) => other.name === one.name) !== index)
  if (twice) throw new Error(`the contract of ${name}: two values of its look would be called ${twice.name}`)

  const values = Object.values(contract.parts).flatMap(({ about: _about, on: _on, ...rest }) =>
    Object.values(rest),
  )
  const kinds = values.some((value) => runsAlong(value as Value, "entry"))
  const look = [
    `/// The look of ${name}, from its contract: the values of its parts, its movements and its numbers.`,
    `class ${name}Look {`,
    `  const ${name}Look(this.colors, this.text, this.iconScale);`,
    "",
    "  /// The colours in force, from the theme.",
    "  final PmColors colors;",
    "",
    "  /// The text styles in force, from the theme.",
    "  final PmText text;",
    "",
    "  /// How much larger icons and Spinners are with the text of the user, from the theme.",
    "  final double iconScale;",
    ...all.flatMap(({ lines }) => ["", ...lines]),
    ...styles.flatMap((style) => ["", style]),
    "}",
  ].join("\n")
  const defaults = defaultsOf(types)
  const code = [
    ...types.declarations,
    ...(kinds ? [kindDeclaration(contract)] : []),
    ...(defaults ? [defaults] : []),
    look,
  ].join("\n\n")
  return [`// ${GENERATED_BY}`, "", ...importsFor(code), "", code, ""].join("\n")
}
