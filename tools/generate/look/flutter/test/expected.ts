// Tests in Dart for the look file of the contract with every form. What each of them expects is
// worked out here from the contract and the values of the tokens, not from what the writer writes.

import type { Contract, Flag, Value } from "../../../../contracts/types"
import { branches, type End } from "../../../../contracts/value"
import { readTokens, type ColorValue, type ShadowValue, type Token } from "../../../tokens"

const tokens = readTokens()
const token = (name: string): Token => tokens.get(name)!

const COLORS = ["fill", "line", "ring", "color"]

const colorOf = ({ a, r, g, b }: ColorValue) => `const Color.fromARGB(${a}, ${r}, ${g}, ${b})`

/** What a method has to give for one end of a value, as a matcher of Dart. */
function matcher(property: string, end: End): string {
  if (end === "none") return "isNull"
  if (typeof end !== "string") return String(end)
  const name = end.slice(1, -1)
  if (property === "text") {
    const at = (step: string) => token(`${name}.${step}`).light
    const family = (at("family") as string[]).map((one) => `'${one}'`)
    return `isText([${family}], ${at("size")}, ${at("line")}, ${at("weight")}, ${at("tracking")})`
  }
  if (property === "shadow") {
    const { color, offsetX, offsetY, blur, spread } = token(name).light as ShadowValue
    return `isShadow(${colorOf(color)}, ${offsetX}, ${offsetY}, ${blur}, ${spread})`
  }
  return COLORS.includes(property) ? colorOf(token(name).light as ColorValue) : String(token(name).light)
}

const capital = (name: string) => name.replace(/^./, (letter) => letter.toUpperCase())

/** One entry of an axis as an argument of a method. */
function argument(axis: string, entry: string): string {
  if (axis === "state") return `states: ${entry === "rest" ? "{}" : `{LookState.${entry}}`}`
  if (axis === "choice") return `choices: ${entry === "rest" ? "{}" : `{LookChoice.${entry}}`}`
  if (axis === "entry") return `entry: ToggleGroupKind.${entry}`
  if (axis === "variant") return `variant: PmToggleGroupVariant.${entry}`
  if (entry === "set" || entry === "unset") return `has${capital(axis)}: ${entry === "set"}`
  return `${axis}: ${entry}`
}

/** One assertion for each branch of a value that Flutter can take. */
function assertions(method: string, property: string, value: Value | Flag): string[] {
  const all = branches<End>(value as Value).filter(
    ({ axes }) => !axes.some(({ entry }) => entry === "pointer" || entry === "wide"),
  )
  const seen = [...new Set(all.flatMap(({ axes }) => axes.map(({ axis }) => axis)))]
  const asked = seen.filter((axis) => axis !== "device" && axis !== "window")
  /** An axis that a branch does not run along still has to be given. */
  const any = (axis: string) =>
    all.flatMap(({ axes }) => axes).find((step) => step.axis === axis && step.entry !== "rest")!.entry
  return all.map(({ axes, end }) => {
    const given = asked.map((axis) =>
      argument(axis, axes.find((step) => step.axis === axis)?.entry ?? any(axis)),
    )
    return `expect(look.${method}(${given.join(", ")}), ${matcher(property, end)});`
  })
}

const head = (...more: string[]) => `
  import 'dart:ui';

  import 'package:flutter_test/flutter_test.dart';
  import 'package:pickman/src/shared/look.dart';
  import 'package:pickman/src/toggle_group/look.g.dart';
  import 'package:pickman/src/tokens/tokens.dart';
  ${more.map((file) => `import 'package:pickman/src/${file}.dart';`).join("\n")}

  const look = ToggleGroupLook(PmColors.light, PmText.base, 1);
`

/** Every branch of every value, every movement, every number and every default. */
export function lookTests(contract: Contract): string {
  const parts = Object.entries(contract.parts).map(([part, { about: _about, on: _on, ...values }]) => {
    const lines = Object.entries(values).flatMap(([property, value]) =>
      assertions(`${part}${capital(property)}`, property, value as Value),
    )
    return `test('every value of ${part}', () { ${lines.join("\n")} });`
  })
  return `${head("behavior/spring", "tokens/value")}
    Matcher isText(List<String> family, num size, num line, int weight, num tracking) => isA<LookText>()
        .having((it) => it.family, 'family', family)
        .having((it) => it.size, 'size', size)
        .having((it) => it.line, 'line', line)
        .having((it) => it.weight, 'weight', weight)
        .having((it) => it.tracking, 'tracking', tracking);

    Matcher isShadow(Color color, num x, num y, num blur, num spread) => isA<PmBoxShadow>()
        .having((it) => it.color, 'color', color)
        .having((it) => it.offsetX, 'offsetX', x)
        .having((it) => it.offsetY, 'offsetY', y)
        .having((it) => it.blur, 'blur', blur)
        .having((it) => it.spread, 'spread', spread);

    Matcher isSpring(num stiffness, num damping, num mass) => isA<PmSpring>()
        .having((it) => it.stiffness, 'stiffness', stiffness)
        .having((it) => it.damping, 'damping', damping)
        .having((it) => it.mass, 'mass', mass);

    Matcher isTimed(int ms, List<double> curve) => isA<PmTimed>()
        .having((it) => it.duration, 'duration', Duration(milliseconds: ms))
        .having((it) => [it.curve.x1, it.curve.y1, it.curve.x2, it.curve.y2], 'curve', curve);

    void main() {
      ${parts.join("\n")}

      test('a value that a map leaves out is unset', () {
        expect(look.rowColor(entry: ToggleGroupKind.separator), isNull);
        expect(look.labelUnderline(variant: PmToggleGroupVariant.primary, states: {LookState.hover}), isFalse);
      });

      test('the smallest press area', () => expect(look.pressArea(), 48));

      test('the last choice that a value names counts', () {
        expect(look.markLine(choices: {LookChoice.selected, LookChoice.checked}), PmColors.light.foreground);
        expect(look.markLine(choices: {LookChoice.mixed, LookChoice.checked}), PmColors.light.outline);
      });

      test('the colours and the texts are those it is given', () {
        const dark = ToggleGroupLook(PmColors.dark, PmText.base, 1);
        expect(dark.controlFill(states: {}), PmColors.dark.card);
        expect(dark.controlFill(states: {}), isNot(PmColors.light.card));
      });

      test('every movement', () {
        final scale = ToggleGroupLook.controlScaleMotion;
        expect(scale.transition, isSpring(500, 30, 0.6));
        expect([scale.from, scale.to, scale.values, scale.follows], [null, null, null, null]);
        expect([scale.unit, scale.reduced], [LookUnit.none, LookReduced.jump]);

        final x = ToggleGroupLook.markXMotion;
        expect(x.transition, isSpring(800, 80, 4));
        expect([x.from, x.to], [0, 20]);
        expect([x.unit, x.reduced, x.delay, x.loop], [LookUnit.px, LookReduced.jump, Duration.zero, false]);

        final fill = ToggleGroupLook.controlFillMotion;
        expect(fill.transition, isTimed(160, [0.4, 0, 0.2, 1]));
        expect(fill.reduced, LookReduced.keep);

        final shake = ToggleGroupLook.controlXMotion;
        expect(shake.values, [0, -6, 6, -4, 4, -2, 0]);
        expect(shake.transition, isTimed(450, [0, 0, 1, 1]));
        expect([shake.delay, shake.unit], [const Duration(milliseconds: 40), LookUnit.px]);

        final turn = ToggleGroupLook.markTurnMotion;
        expect([turn.from, turn.to, turn.loop], [0, 360, true]);
        expect([turn.unit, turn.reduced], [LookUnit.none, LookReduced.pulse]);

        final pulse = ToggleGroupLook.markOpacityMotion;
        expect([pulse.values, pulse.loop], [[1, 0.4, 1], true]);
        expect(pulse.transition, isTimed(1400, [0.77, 0, 0.175, 1]));
        expect(pulse.reduced, LookReduced.keep);
      });

      test('every number', () {
        const int rows = ToggleGroupLook.pageRows;
        expect(rows, 10);
        expect([ToggleGroupLook.edge, ToggleGroupLook.dragSpeed, ToggleGroupLook.smaller], [8.0, 900.0, 0.05]);
      });

      test('every default', () {
        expect(ToggleGroupDefaults.variant, PmToggleGroupVariant.primary);
        expect(ToggleGroupDefaults.rows, 3);
        expect([ToggleGroupDefaults.multiple, ToggleGroupDefaults.pressed], [false, false]);
        expect([ToggleGroupDefaults.loading, ToggleGroupDefaults.disabled], [false, false]);
      });
    }
  `
}

/** The fill of the part control names hover, pressed and disabled, beside rest. */
export const pairTests = `${head()}
  void main() {
    const colors = PmColors.light;
    void gives(String name, Set<LookState> states, Color expected) =>
        test(name, () => expect(look.controlFill(states: states), expected));

    gives('hover and pressed', {LookState.hover, LookState.pressed}, colors.pressed);
    gives('pressed and hover, in the other order', {LookState.pressed, LookState.hover}, colors.pressed);
    gives('hover and disabled', {LookState.disabled, LookState.hover}, colors.background);
    gives('pressed and disabled', {LookState.pressed, LookState.disabled}, colors.background);
    gives('all three', {LookState.disabled, LookState.pressed, LookState.hover}, colors.background);

    for (final other in [LookState.active, LookState.focus, LookState.error, LookState.loading]) {
      gives('\${other.name} alone', {other}, colors.card);
      gives('\${other.name} and hover', {other, LookState.hover}, colors.hover);
      gives('\${other.name} and pressed', {other, LookState.pressed}, colors.pressed);
      gives('\${other.name} and disabled', {other, LookState.disabled}, colors.background);
    }

    test('two of the ring, which names every state', () {
      expect(look.controlRing(states: {LookState.focus, LookState.pressed}), colors.ring);
      expect(look.controlRing(states: {LookState.focus, LookState.error}), colors.destructiveTintHover);
      expect(look.controlRing(states: {LookState.error, LookState.loading}), colors.primaryTint);
      expect(look.controlRing(states: {LookState.active, LookState.hover}), colors.borderStrong);
    });

    test('a state inside an option', () {
      expect(look.faceFill(pressed: true, states: {LookState.pressed, LookState.hover}), colors.primaryPressed);
      expect(look.faceFill(pressed: false, states: {LookState.hover}), colors.background);
    });
  }
`

/** What the contract with every form has on other platforms only: several movements of one property,
 * told apart by when they play and by what must hold, and one that follows another. */
export const movementTests = `
  import 'package:flutter_test/flutter_test.dart';
  import 'package:pickman/src/shared/look.dart';
  import 'package:pickman/src/tabs/look.g.dart';

  void main() {
    test('movements of one property are told apart', () {
      expect(TabsLook.markScaleWhenItOpensIfStretchIsFalseMotion.from, 0.5);
      expect(TabsLook.markScaleWhenItOpensIfStretchIsTrueMotion.from, 0.7);
      expect([TabsLook.panelYWhenItOpensMotion.from, TabsLook.panelYWhenItClosesMotion.from], [1, 0]);
      expect(TabsLook.panelYWhenItOpensMotion.unit, LookUnit.share);
    });

    test('a movement follows the one that plays with it', () {
      final fade = TabsLook.panelOpacityMotion;
      expect(fade.follows, same(TabsLook.panelYWhenItClosesMotion));
      expect([fade.transition, fade.values, fade.at], [null, [1, 1, 0], [0, 0.12, 1]]);
      expect([fade.unit, fade.reduced], [LookUnit.none, LookReduced.keep]);
    });
  }
`
