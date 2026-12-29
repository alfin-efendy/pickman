// One name rule per platform, from the path of a token.
// color.primary.text becomes --pm-color-primary-text in CSS, PmColors.light.primaryText in Dart
// and Colors::LIGHT.primary_text in Rust. The groups space, radius, control, breakpoint,
// opacity, text, shadow and motion follow the same rule.

/** The theme reads colours as `colors`; every other group keeps its name. */
const GROUP_NAMES: Record<string, string> = { color: "colors" }

const groupName = (group: string) => GROUP_NAMES[group] ?? group
const capital = (step: string) => step.replace(/^./, (letter) => letter.toUpperCase())
const kebab = (step: string) => step.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const snake = (step: string) => step.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

/** `--pm-color-primary-text` */
export function cssVariable(path: string[]): string {
  return `--pm-${path.map(kebab).join("-")}`
}

/** `PmColors` */
export function dartClass(group: string): string {
  return `Pm${capital(groupName(group))}`
}

/** `primaryText` */
export function dartField(path: string[]): string {
  return path
    .slice(1)
    .map((step, index) => (index === 0 ? step : capital(step)))
    .join("")
}

/** `Colors` */
export function rustType(group: string): string {
  return capital(groupName(group))
}

/** `primary_text` */
export function rustField(path: string[]): string {
  return path.slice(1).map(snake).join("_")
}
